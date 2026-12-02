import { Injectable, Logger } from '@nestjs/common';
import { fetchJson, HttpStatusError } from '../common/http';
import { RateLimiter, sleep } from '../common/rate-limiter';
import { DeezerArtist, DeezerTrack, pickBestDeezerArtist, pickBestDeezerTrack } from './deezer-match';

const BASE = 'https://api.deezer.com';

export interface DeezerAlbumInfo {
  releaseYear?: number;
  genres: string[];
}

interface DeezerErrorBody {
  error?: { type?: string; message?: string; code?: number };
}

export class DeezerError extends Error {
  constructor(
    readonly code: number | undefined,
    message: string,
  ) {
    super(message);
    this.name = 'DeezerError';
  }
}

/**
 * Deezer public API client (no key). Deezer allows ~50 requests / 5 s per IP,
 * so every call goes through one shared limiter and quota errors (code 4) are retried.
 */
@Injectable()
export class DeezerClient {
  private readonly logger = new Logger(DeezerClient.name);
  private readonly limiter = new RateLimiter({ concurrency: 8, limit: 40, intervalMs: 5_000 });

  async get<T>(path: string, params: Record<string, string | number> = {}, signal?: AbortSignal): Promise<T | null> {
    const url = new URL(path, BASE);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    for (let attempt = 0; ; attempt++) {
      let body: (T & DeezerErrorBody) | undefined;
      try {
        body = await this.limiter.schedule(() => fetchJson<T & DeezerErrorBody>(url.toString(), { signal, timeoutMs: 8_000 }), signal);
      } catch (err) {
        if (err instanceof HttpStatusError && err.status >= 500 && attempt < 2) {
          await sleep(500 * (attempt + 1), signal);
          continue;
        }
        throw err;
      }
      const error = body?.error;
      if (!error) return body ?? null;
      if (error.code === 4 && attempt < 4) {
        // Quota exceeded: back off and retry.
        this.logger.debug(`Deezer quota hit, retrying (${attempt + 1})`);
        await sleep(1_000 * (attempt + 1), signal);
        continue;
      }
      if (error.code === 800) return null; // "no data"
      throw new DeezerError(error.code, error.message ?? 'Deezer error');
    }
  }

  async searchTracks(q: string, limit = 10, signal?: AbortSignal): Promise<DeezerTrack[]> {
    const res = await this.get<{ data?: DeezerTrack[] }>('/search', { q, limit }, signal);
    return res?.data ?? [];
  }

  async searchArtists(q: string, limit = 10, signal?: AbortSignal): Promise<DeezerArtist[]> {
    const res = await this.get<{ data?: DeezerArtist[] }>('/search/artist', { q, limit }, signal);
    return res?.data ?? [];
  }

  /** Strict search first (artist:"…" track:"…"), loose search as fallback. */
  async findTrack(title: string, artist: string, signal?: AbortSignal): Promise<DeezerTrack | null> {
    const clean = (s: string) => s.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim();
    const query = { title, artist };
    const strict = await this.searchTracks(`artist:"${clean(artist)}" track:"${clean(title)}"`, 10, signal);
    const strictBest = pickBestDeezerTrack(query, strict);
    if (strictBest) return strictBest.track;
    const loose = await this.searchTracks(`${clean(artist)} ${clean(title)}`, 15, signal);
    return pickBestDeezerTrack(query, loose)?.track ?? null;
  }

  async findArtist(name: string, signal?: AbortSignal): Promise<DeezerArtist | null> {
    const results = await this.searchArtists(name, 10, signal);
    return pickBestDeezerArtist(name, results);
  }

  async album(id: number, signal?: AbortSignal): Promise<DeezerAlbumInfo | null> {
    const res = await this.get<{ release_date?: string; genres?: { data?: { name: string }[] } }>(`/album/${id}`, {}, signal);
    if (!res) return null;
    const year = Number.parseInt((res.release_date ?? '').slice(0, 4), 10);
    return {
      releaseYear: Number.isFinite(year) && year > 1800 ? year : undefined,
      genres: (res.genres?.data ?? []).map((g) => g.name).filter(Boolean),
    };
  }

  async artistTopTrack(id: number, signal?: AbortSignal): Promise<DeezerTrack | null> {
    const res = await this.get<{ data?: DeezerTrack[] }>(`/artist/${id}/top`, { limit: 1 }, signal);
    return res?.data?.[0] ?? null;
  }
}
