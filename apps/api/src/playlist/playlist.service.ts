import { BadRequestException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { trackKey } from '@spotless/wrapped-core';
import { deezerPreviewUrl } from '../common/public-url';
import { artistSimilarity, titleSimilarity } from '../metadata/deezer-match';
import { normalizeText } from '../common/text';
import { TtlCache } from '../common/ttl-cache';
import type { DeezerTrack } from '../metadata/deezer-match';
import { DeezerClient } from '../metadata/deezer.client';
import { MetadataService } from '../metadata/metadata.service';
import {
  PlaylistProvider,
  PlaylistRef,
  RawPlaylist,
  RawPlaylistItem,
  cleanChannel,
  extractYtInitialData,
  guessArtistTitle,
  parseApplePlaylist,
  parsePlaylistUrl,
  parseYoutubePlaylist,
  stripNoise,
  yearFromTitle,
} from './playlist-parse';

export interface PlaylistTrack {
  rank: number;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  durationMs?: number;
  /** True when we found the song in the catalog (canonical names + artwork). */
  matched: boolean;
}

export interface PlaylistResult {
  provider: PlaylistProvider;
  title: string;
  year: number;
  total: number;
  matched: number;
  tracks: PlaylistTrack[];
}

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const MAX_ITEMS = 200;

@Injectable()
export class PlaylistService {
  private readonly logger = new Logger(PlaylistService.name);
  private readonly cache = new TtlCache<PlaylistResult>(60 * 60 * 1000, 200);
  private readonly jobs = new Map<string, Promise<PlaylistResult>>();

  constructor(
    private readonly deezer: DeezerClient,
    private readonly metadata: MetadataService,
    private readonly config: ConfigService,
  ) {}

  async import(url: string): Promise<PlaylistResult> {
    let ref = parsePlaylistUrl(url);
    if (!ref) throw new BadRequestException({ error: 'unsupported_url' });
    if (ref.provider === 'deezer' && !ref.id) ref = await this.resolveDeezerShortLink(ref.url);

    const cacheKey = `${ref.provider}:${ref.id}`;
    const hit = this.cache.get(cacheKey);
    if (hit) return hit;
    const running = this.jobs.get(cacheKey);
    if (running) return running;

    const job = this.run(ref)
      .then((res) => {
        this.cache.set(cacheKey, res);
        return res;
      })
      .finally(() => this.jobs.delete(cacheKey));
    this.jobs.set(cacheKey, job);
    return job;
  }

  private async run(ref: PlaylistRef): Promise<PlaylistResult> {
    const raw = await this.fetchRaw(ref);
    if (!raw.items.length) throw new HttpException({ error: 'playlist_empty' }, 422);
    const items = raw.items.slice(0, MAX_ITEMS);

    const tracks = await Promise.all(items.map((it) => this.resolveItem(it)));
    const matched = tracks.filter((t) => t.matched).length;
    this.logger.log(`Playlist ${ref.provider}:${ref.id} "${raw.title}" → ${matched}/${tracks.length} matched`);
    return {
      provider: ref.provider,
      title: raw.title,
      year: yearFromTitle(raw.title, new Date().getFullYear()),
      total: tracks.length,
      matched,
      tracks,
    };
  }

  /* ------------------------------------------------------------- fetching */

  private async fetchRaw(ref: PlaylistRef): Promise<RawPlaylist> {
    if (ref.provider === 'deezer') return this.fetchDeezer(ref.id);
    const html = await this.fetchHtml(ref.url);
    if (ref.provider === 'apple') return parseApplePlaylist(html);
    const data = extractYtInitialData(html);
    if (!data) throw new NotFoundException({ error: 'playlist_not_found' });
    return parseYoutubePlaylist(data);
  }

  private async fetchHtml(url: string): Promise<string> {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15_000),
      headers: {
        'user-agent': BROWSER_UA,
        'accept-language': 'en-US,en;q=0.9',
        // skip the EU cookie-consent interstitial
        cookie: 'SOCS=CAI; CONSENT=YES+',
      },
    });
    if (res.status === 404) throw new NotFoundException({ error: 'playlist_not_found' });
    if (!res.ok) throw new HttpException({ error: 'playlist_unavailable' }, 502);
    return res.text();
  }

  private async fetchDeezer(id: string): Promise<RawPlaylist> {
    type Page = { data?: DeezerTrack[]; next?: string };
    const head = await this.deezer.get<{ title?: string; description?: string; tracks?: Page }>(`/playlist/${id}`);
    if (!head) throw new NotFoundException({ error: 'playlist_not_found' });
    const all: DeezerTrack[] = [...(head.tracks?.data ?? [])];
    let next = head.tracks?.next;
    while (next && all.length < MAX_ITEMS) {
      const u = new URL(next);
      const page = await this.deezer.get<Page>(u.pathname, Object.fromEntries(u.searchParams));
      all.push(...(page?.data ?? []));
      next = page?.next;
    }
    return {
      title: head.title ?? '',
      description: head.description,
      items: all.map((t, i) => ({
        rank: i + 1,
        rawTitle: t.title,
        channel: t.artist?.name,
        durationMs: t.duration ? t.duration * 1000 : undefined,
        thumbnailUrl: t.album?.cover_xl,
        clean: { title: t.title_short ?? t.title, artist: t.artist?.name ?? '', album: t.album?.title },
        // keep the exact Deezer track so we don't need to search for it
        deezer: t,
      })) as RawPlaylistItem[],
    };
  }

  private async resolveDeezerShortLink(url: string): Promise<PlaylistRef> {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8_000) });
    const location = res.headers.get('location') ?? '';
    const ref = parsePlaylistUrl(location);
    if (!ref || !ref.id) throw new BadRequestException({ error: 'unsupported_url' });
    return ref;
  }

  /* ------------------------------------------------------------ matching */

  private async resolveItem(item: RawPlaylistItem & { deezer?: DeezerTrack }): Promise<PlaylistTrack> {
    let track: DeezerTrack | null = item.deezer ?? null;
    let fallback = { title: item.clean?.title ?? stripNoise(item.rawTitle), artist: item.clean?.artist ?? cleanChannel(item.channel) };

    try {
      if (!track && item.clean) {
        track = await this.deezer.findTrack(item.clean.title, item.clean.artist);
      } else if (!track) {
        const guess = guessArtistTitle(item.rawTitle, item.channel);
        fallback = { title: guess.title, artist: guess.artist || cleanChannel(item.channel) };
        if (guess.artist) track = await this.deezer.findTrack(guess.title, guess.artist);
        if (!track) {
          const candidates = await this.deezer.searchTracks(guess.query.slice(0, 120), 10);
          track = pickLooseMatch(`${item.rawTitle} ${item.channel ?? ''}`, guess, candidates);
        }
        if (!track) {
          // last resort: search the song title alone ("fionaapple" style channels, "feat." in titles)
          const bareTitle = guess.title.replace(/\s+(?:feat\.?|ft\.?|featuring)\s+.*$/i, '');
          const candidates = await this.deezer.searchTracks(bareTitle.slice(0, 120), 15);
          track = pickLooseMatch(`${item.rawTitle} ${item.channel ?? ''}`, { ...guess, title: bareTitle }, candidates);
        }
      }
    } catch (err) {
      this.logger.debug(`Match failed for "${item.rawTitle}": ${(err as Error).message}`);
    }

    if (!track) {
      return {
        rank: item.rank,
        title: fallback.title,
        artist: fallback.artist,
        album: item.clean?.album,
        artworkUrl: item.thumbnailUrl,
        durationMs: item.durationMs,
        matched: false,
      };
    }

    // Provider names are already clean for Apple/Deezer; for YouTube use the catalog's.
    const title = item.clean?.title ?? track.title_short ?? track.title;
    const artist = item.clean?.artist ?? track.artist.name;
    await this.metadata.seedFromDeezer(trackKey(artist, title), track).catch(() => undefined);
    return {
      rank: item.rank,
      title,
      artist,
      album: track.album?.title ?? item.clean?.album,
      artworkUrl: track.album?.cover_xl ?? item.thumbnailUrl,
      previewUrl: track.preview ? deezerPreviewUrl(this.config, track.id) : undefined,
      durationMs: track.duration ? track.duration * 1000 : item.durationMs,
      matched: true,
    };
  }
}

/**
 * Accept a free-text search result only when its title and artist both appear in the
 * original video title/channel (or are very similar to our guess).
 */
export function pickLooseMatch(haystack: string, guess: { title: string; artist: string }, candidates: DeezerTrack[]): DeezerTrack | null {
  const hay = ` ${normalizeText(haystack)} `;
  const compactHay = hay.replace(/\s+/g, '');
  const contains = (s: string) => {
    const n = normalizeText(s);
    return n.length > 1 && hay.includes(` ${n} `);
  };
  // "fionaapple" / "limpbizkit" channels: compare without spaces
  const containsCompact = (s: string) => {
    const n = normalizeText(s).replace(/\s+/g, '');
    return n.length > 3 && compactHay.includes(n);
  };
  for (const c of candidates) {
    const title = c.title_short ?? c.title;
    const titleOk = contains(title) || titleSimilarity(guess.title, title) >= 0.85;
    const artistOk =
      contains(c.artist.name) ||
      containsCompact(c.artist.name) ||
      (!!guess.artist && artistSimilarity(guess.artist, c.artist.name) >= 0.75);
    if (titleOk && artistOk) return c;
  }
  return null;
}
