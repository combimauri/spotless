import { Injectable, Logger } from '@nestjs/common';
import { fetchJson, HttpStatusError } from '../common/http';
import { RateLimiter } from '../common/rate-limiter';
import { scoreTrackCandidate } from './deezer-match';

interface ItunesSong {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  releaseDate?: string;
  primaryGenreName?: string;
}

export interface ItunesMatch {
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  durationMs?: number;
  releaseYear?: number;
  genre?: string;
}

/**
 * iTunes Search API, used only as a fallback for missing artwork/preview.
 * It is heavily rate-limited (~20 req/min), so it has its own limiter, a queue cap
 * and a cool-down after 403/429 answers.
 */
@Injectable()
export class ItunesClient {
  private readonly logger = new Logger(ItunesClient.name);
  private readonly limiter = new RateLimiter({ concurrency: 2, limit: 18, intervalMs: 60_000 });
  private cooldownUntil = 0;

  /** False when calling now would just queue up behind a long backlog or hit a cool-down. */
  get available(): boolean {
    return Date.now() >= this.cooldownUntil && this.limiter.pending < 6;
  }

  async findSong(title: string, artist: string, signal?: AbortSignal): Promise<ItunesMatch | null> {
    if (!this.available) return null;
    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('entity', 'song');
    url.searchParams.set('limit', '8');
    url.searchParams.set('term', `${artist} ${title}`.slice(0, 200));
    try {
      const res = await this.limiter.schedule(
        () => fetchJson<{ results?: ItunesSong[] }>(url.toString(), { signal, timeoutMs: 8_000 }),
        signal,
      );
      let best: { song: ItunesSong; score: number } | null = null;
      for (const song of res?.results ?? []) {
        if (!song.trackName || !song.artistName) continue;
        const score = scoreTrackCandidate({ title, artist }, { title: song.trackName, artist: song.artistName });
        if (score >= 0.6 && (!best || score > best.score)) best = { song, score };
      }
      if (!best) return null;
      const s = best.song;
      const year = Number.parseInt((s.releaseDate ?? '').slice(0, 4), 10);
      return {
        title: s.trackName,
        artist: s.artistName,
        album: s.collectionName,
        artworkUrl: s.artworkUrl100?.replace(/\/\d+x\d+bb\./, '/600x600bb.'),
        previewUrl: s.previewUrl,
        durationMs: s.trackTimeMillis,
        releaseYear: Number.isFinite(year) ? year : undefined,
        genre: s.primaryGenreName,
      };
    } catch (err) {
      if (err instanceof HttpStatusError && (err.status === 403 || err.status === 429)) {
        this.cooldownUntil = Date.now() + 60_000;
        this.logger.warn(`iTunes rate limited (HTTP ${err.status}), cooling down 60s`);
      }
      return null;
    }
  }
}
