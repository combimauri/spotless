import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ArtistMeta, MetadataResponse, TrackMeta } from '@spotless/wrapped-core';
import { deezerPreviewUrl } from '../common/public-url';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DeezerTrack, usableDeezerImage } from './deezer-match';
import { DeezerAlbumInfo, DeezerClient } from './deezer.client';
import { ItunesClient } from './itunes.client';
import { ArtistRequestDto, MetadataRequestDto, TrackRequestDto } from './metadata.dto';

const DAY = 24 * 60 * 60 * 1000;
const FOUND_TTL = 30 * DAY;
const NOT_FOUND_TTL = 7 * DAY;
const ALBUM_TTL = 180 * DAY;
/** After this, the request answers with what is ready; the rest keeps filling the cache. */
const RESPONSE_BUDGET_MS = 40_000;
/** iTunes fallbacks allowed per request (it is limited to ~20/min globally). */
const ITUNES_PER_REQUEST = 6;

interface CachedTrack {
  v: 1;
  found: boolean;
  /** previewUrl here is only set for stable (iTunes) previews. */
  meta: TrackMeta;
  deezerTrackId?: number;
  /** Deezer has a preview; served through /api/preview/deezer/:id because Deezer URLs expire. */
  deezerPreview?: boolean;
  deezerAlbumId?: number;
  deezerArtistId?: number;
}

interface CachedArtist {
  v: 1;
  found: boolean;
  meta: ArtistMeta;
  deezerId?: number;
}

export type MetadataResult = MetadataResponse & { incomplete?: boolean };

function isFresh(entry: { found: boolean } | undefined, updatedAt: Date): boolean {
  if (!entry || (entry as { v?: number }).v !== 1) return false;
  const age = Date.now() - updatedAt.getTime();
  return age < (entry.found ? FOUND_TTL : NOT_FOUND_TTL);
}

function compact<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '')) as T;
}

@Injectable()
export class MetadataService {
  private readonly logger = new Logger(MetadataService.name);
  private readonly trackJobs = new Map<string, Promise<CachedTrack>>();
  private readonly artistJobs = new Map<string, Promise<CachedArtist>>();
  private readonly albumJobs = new Map<number, Promise<DeezerAlbumInfo | null>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly deezer: DeezerClient,
    private readonly itunes: ItunesClient,
    private readonly config: ConfigService,
  ) {}

  async resolve(request: MetadataRequestDto): Promise<MetadataResult> {
    const tracks = uniqueBy(request.tracks ?? [], (t) => t.key);
    const artists = uniqueBy(request.artists ?? [], (a) => a.key);
    const response: MetadataResult = { tracks: {}, artists: {} };
    const itunesBudget = { left: ITUNES_PER_REQUEST };

    const [trackRows, artistRows] = await Promise.all([
      tracks.length
        ? this.prisma.trackMetaCache.findMany({ where: { key: { in: tracks.map((t) => t.key) } } })
        : Promise.resolve([]),
      artists.length
        ? this.prisma.artistMetaCache.findMany({ where: { key: { in: artists.map((a) => a.key) } } })
        : Promise.resolve([]),
    ]).catch((err) => {
      this.logger.warn(`Metadata cache read failed: ${(err as Error).message}`);
      return [[], []] as [never[], never[]];
    });

    const trackResults = new Map<string, CachedTrack>();
    for (const row of trackRows) {
      const data = row.data as unknown as CachedTrack;
      if (isFresh(data, row.updatedAt)) trackResults.set(row.key, data);
    }
    const artistResults = new Map<string, CachedArtist>();
    for (const row of artistRows) {
      const data = row.data as unknown as CachedArtist;
      if (isFresh(data, row.updatedAt)) artistResults.set(row.key, data);
    }

    const pending: Promise<unknown>[] = [];
    const trackPromises = new Map<string, Promise<CachedTrack>>();
    for (const t of tracks) {
      if (trackResults.has(t.key)) continue;
      const p = this.trackJob(t, itunesBudget);
      trackPromises.set(t.key, p);
      pending.push(p.then((r) => trackResults.set(t.key, r)));
    }
    for (const a of artists) {
      if (artistResults.has(a.key)) continue;
      // Genre fallback uses the album of this artist's first requested track.
      const related = tracks.find((t) => t.key.startsWith(`${a.key}::`));
      const relatedTrack = related
        ? (trackPromises.get(related.key) ?? Promise.resolve(trackResults.get(related.key)))
        : undefined;
      const p = this.artistJob(a, relatedTrack);
      pending.push(p.then((r) => artistResults.set(a.key, r)));
    }

    if (pending.length) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const all = Promise.allSettled(pending).then(() => 'done' as const);
      const timeout = new Promise<'timeout'>((resolve) => (timer = setTimeout(() => resolve('timeout'), RESPONSE_BUDGET_MS)));
      const outcome = await Promise.race([all, timeout]);
      clearTimeout(timer);
      if (outcome === 'timeout') response.incomplete = true;
    }

    for (const t of tracks) {
      const r = trackResults.get(t.key);
      if (!r?.found) continue;
      const previewUrl =
        r.deezerPreview && r.deezerTrackId ? deezerPreviewUrl(this.config, r.deezerTrackId) : r.meta.previewUrl;
      response.tracks[t.key] = compact({ ...r.meta, previewUrl, key: t.key });
    }
    for (const a of artists) {
      const r = artistResults.get(a.key);
      if (r?.found) response.artists[a.key] = compact({ ...r.meta, key: a.key, genres: r.meta.genres ?? [] });
    }
    return response;
  }

  /* ------------------------------------------------------------------------ */

  private trackJob(t: TrackRequestDto, itunesBudget: { left: number }): Promise<CachedTrack> {
    const existing = this.trackJobs.get(t.key);
    if (existing) return existing;
    const job = this.lookupTrack(t, itunesBudget).finally(() => this.trackJobs.delete(t.key));
    this.trackJobs.set(t.key, job);
    return job;
  }

  /**
   * Store a track that was already matched elsewhere (e.g. playlist import), so a later
   * /metadata request with the same key is served from cache without searching again.
   */
  async seedFromDeezer(key: string, track: DeezerTrack): Promise<void> {
    const existing = await this.prisma.trackMetaCache.findUnique({ where: { key } });
    if (existing && isFresh(existing.data as unknown as CachedTrack, existing.updatedAt)) return;
    const result: CachedTrack = {
      v: 1,
      found: true,
      deezerTrackId: track.id,
      deezerPreview: !!track.preview,
      deezerAlbumId: track.album?.id,
      deezerArtistId: track.artist?.id,
      meta: {
        key,
        title: track.title,
        artist: track.artist?.name,
        album: track.album?.title,
        artworkUrl: usableDeezerImage(track.album?.cover_xl),
        durationMs: track.duration ? track.duration * 1000 : undefined,
      },
    };
    if (track.album?.id) {
      const album = await this.albumInfo(track.album.id).catch(() => null);
      if (album?.releaseYear) result.meta.releaseYear = album.releaseYear;
      if (album?.genres.length) result.meta.genres = album.genres.map((g) => g.toLowerCase());
    }
    await this.saveTrack(key, result);
  }

  private async lookupTrack(t: TrackRequestDto, itunesBudget: { left: number }): Promise<CachedTrack> {
    let cacheable = true;
    const result: CachedTrack = { v: 1, found: false, meta: { key: t.key } };
    try {
      const track = await this.deezer.findTrack(t.title, t.artist);
      if (track) {
        result.found = true;
        result.deezerTrackId = track.id;
        result.deezerPreview = !!track.preview;
        result.deezerAlbumId = track.album?.id;
        result.deezerArtistId = track.artist?.id;
        result.meta = {
          key: t.key,
          title: track.title,
          artist: track.artist?.name,
          album: track.album?.title,
          artworkUrl: usableDeezerImage(track.album?.cover_xl),
          durationMs: track.duration ? track.duration * 1000 : undefined,
        };
        if (track.album?.id) {
          const album = await this.albumInfo(track.album.id);
          if (album?.releaseYear) result.meta.releaseYear = album.releaseYear;
          if (album?.genres.length) result.meta.genres = album.genres.map((g) => g.toLowerCase());
        }
      }
    } catch (err) {
      cacheable = false;
      this.logger.debug(`Deezer track lookup failed for "${t.artist} - ${t.title}": ${(err as Error).message}`);
    }

    if ((!result.meta.artworkUrl || !result.deezerPreview) && itunesBudget.left > 0 && this.itunes.available) {
      itunesBudget.left--;
      const hit = await this.itunes.findSong(t.title, t.artist);
      if (hit) {
        result.meta.artworkUrl ??= hit.artworkUrl;
        if (!result.deezerPreview) result.meta.previewUrl ??= hit.previewUrl;
        if (!result.found) {
          result.found = true;
          result.meta.title ??= hit.title;
          result.meta.artist ??= hit.artist;
          result.meta.album ??= hit.album;
          result.meta.durationMs ??= hit.durationMs;
          result.meta.releaseYear ??= hit.releaseYear;
          if (hit.genre) result.meta.genres ??= [hit.genre.toLowerCase()];
        }
      }
    }

    if (cacheable) await this.saveTrack(t.key, result);
    return result;
  }

  private artistJob(a: ArtistRequestDto, relatedTrack?: Promise<CachedTrack | undefined>): Promise<CachedArtist> {
    const existing = this.artistJobs.get(a.key);
    if (existing) return existing;
    const job = this.lookupArtist(a, relatedTrack).finally(() => this.artistJobs.delete(a.key));
    this.artistJobs.set(a.key, job);
    return job;
  }

  private async lookupArtist(a: ArtistRequestDto, relatedTrack?: Promise<CachedTrack | undefined>): Promise<CachedArtist> {
    let cacheable = true;
    const result: CachedArtist = { v: 1, found: false, meta: { key: a.key, genres: [] } };

    const deezerArtist = await this.deezer.findArtist(a.name).catch((err) => {
      cacheable = false;
      this.logger.debug(`Deezer artist lookup failed for "${a.name}": ${(err as Error).message}`);
      return null;
    });

    if (deezerArtist) {
      result.found = true;
      result.deezerId = deezerArtist.id;
      result.meta.name = deezerArtist.name;
      result.meta.imageUrl = usableDeezerImage(deezerArtist.picture_xl);
    }
    // Genres: Deezer genres of the album of the artist's top track.
    {
      try {
        const related = relatedTrack ? await relatedTrack.catch(() => undefined) : undefined;
        let albumId = related?.found ? related.deezerAlbumId : undefined;
        if (!albumId && deezerArtist) albumId = (await this.deezer.artistTopTrack(deezerArtist.id))?.album?.id;
        if (albumId) {
          const album = await this.albumInfo(albumId);
          if (album?.genres.length) {
            result.found = true;
            result.meta.genres = album.genres.map((g) => g.toLowerCase()).slice(0, 5);
          }
        }
      } catch (err) {
        this.logger.debug(`Genre fallback failed for "${a.name}": ${(err as Error).message}`);
      }
    }

    if (cacheable) await this.saveArtist(a.key, result);
    return result;
  }

  /** Release year + genres of a Deezer album (cached in Postgres for months). */
  albumInfo(id: number): Promise<DeezerAlbumInfo | null> {
    const existing = this.albumJobs.get(id);
    if (existing) return existing;
    const job = (async () => {
      const cached = await this.prisma.deezerAlbumCache.findUnique({ where: { id } }).catch(() => null);
      if (cached && Date.now() - cached.updatedAt.getTime() < ALBUM_TTL) {
        return { releaseYear: cached.releaseYear ?? undefined, genres: cached.genres };
      }
      const info = await this.deezer.album(id).catch(() => null);
      if (info) {
        const data = { releaseYear: info.releaseYear ?? null, genres: info.genres };
        await this.prisma.deezerAlbumCache
          .upsert({ where: { id }, create: { id, ...data }, update: data })
          .catch((err) => this.logger.warn(`Album cache write failed: ${(err as Error).message}`));
      }
      return info;
    })().finally(() => this.albumJobs.delete(id));
    this.albumJobs.set(id, job);
    return job;
  }

  private async saveTrack(key: string, value: CachedTrack): Promise<void> {
    const data = JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    await this.prisma.trackMetaCache
      .upsert({ where: { key }, create: { key, data }, update: { data } })
      .catch((err) => this.logger.warn(`Track cache write failed: ${(err as Error).message}`));
  }

  private async saveArtist(key: string, value: CachedArtist): Promise<void> {
    const data = JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    await this.prisma.artistMetaCache
      .upsert({ where: { key }, create: { key, data }, update: { data } })
      .catch((err) => this.logger.warn(`Artist cache write failed: ${(err as Error).message}`));
  }
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
