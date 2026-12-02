import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { deezerPreviewUrl } from '../common/public-url';
import { TtlCache } from '../common/ttl-cache';
import { DeezerArtist, DeezerTrack, usableDeezerImage } from '../metadata/deezer-match';
import { DeezerClient } from '../metadata/deezer.client';
import { PrismaService } from '../prisma/prisma.service';

export type SearchType = 'artist' | 'track' | 'album';

export interface SearchArtistResult {
  id: number;
  name: string;
  imageUrl?: string;
}

export interface SearchTrackResult {
  id: number;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  durationMs?: number;
  releaseYear?: number;
}

export interface SearchAlbumResult {
  id: number;
  title: string;
  artist: string;
  artworkUrl?: string;
  releaseYear?: number;
}

export type SearchResult = SearchArtistResult | SearchTrackResult | SearchAlbumResult;

interface DeezerAlbum {
  id: number;
  title: string;
  cover_xl?: string;
  artist?: { name: string };
  release_date?: string;
}

function strip<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '')) as T;
}

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private readonly cache = new TtlCache<SearchResult[]>(10 * 60_000, 1_000);

  constructor(
    private readonly deezer: DeezerClient,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async search(type: SearchType, q: string, limit: number): Promise<SearchResult[]> {
    const cacheKey = `${type}|${limit}|${q.toLowerCase()}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;
    let results: SearchResult[];
    try {
      results = await this.fetch(type, q, limit);
    } catch (err) {
      this.logger.warn(`Search failed (${type} "${q}"): ${(err as Error).message}`);
      throw new ServiceUnavailableException({ error: 'search_unavailable' });
    }
    this.cache.set(cacheKey, results);
    return results;
  }

  private async fetch(type: SearchType, q: string, limit: number): Promise<SearchResult[]> {
    if (type === 'artist') {
      const res = await this.deezer.get<{ data?: DeezerArtist[] }>('/search/artist', { q, limit });
      return (res?.data ?? []).map((a) => strip({ id: a.id, name: a.name, imageUrl: usableDeezerImage(a.picture_xl) }));
    }
    if (type === 'album') {
      const res = await this.deezer.get<{ data?: DeezerAlbum[] }>('/search/album', { q, limit });
      const years = await this.cachedAlbumYears((res?.data ?? []).map((a) => a.id));
      return (res?.data ?? []).map((a) =>
        strip({
          id: a.id,
          title: a.title,
          artist: a.artist?.name ?? '',
          artworkUrl: usableDeezerImage(a.cover_xl),
          releaseYear: years.get(a.id),
        }),
      );
    }
    const res = await this.deezer.get<{ data?: DeezerTrack[] }>('/search', { q, limit });
    const tracks = res?.data ?? [];
    const years = await this.albumYears(tracks.map((t) => t.album?.id).filter((id): id is number => !!id));
    return tracks.map((t) =>
      strip({
        id: t.id,
        title: t.title,
        artist: t.artist?.name ?? '',
        album: t.album?.title,
        artworkUrl: usableDeezerImage(t.album?.cover_xl),
        previewUrl: t.preview ? deezerPreviewUrl(this.config, t.id) : undefined,
        durationMs: t.duration ? t.duration * 1000 : undefined,
        releaseYear: years.get(t.album?.id),
      }),
    );
  }

  private async cachedAlbumYears(ids: number[]): Promise<Map<number | undefined, number>> {
    const map = new Map<number | undefined, number>();
    if (!ids.length) return map;
    const rows = await this.prisma.deezerAlbumCache
      .findMany({ where: { id: { in: ids } }, select: { id: true, releaseYear: true } })
      .catch(() => []);
    for (const r of rows) if (r.releaseYear) map.set(r.id, r.releaseYear);
    return map;
  }

  /** Release years for track results: DB cache first, then Deezer /album (cached for later). */
  private async albumYears(ids: number[]): Promise<Map<number | undefined, number>> {
    const unique = [...new Set(ids)];
    const map = await this.cachedAlbumYears(unique);
    const missing = unique.filter((id) => !map.has(id));
    await Promise.all(
      missing.map(async (id) => {
        const info = await this.deezer.album(id).catch(() => null);
        if (!info) return;
        if (info.releaseYear) map.set(id, info.releaseYear);
        const data = { releaseYear: info.releaseYear ?? null, genres: info.genres };
        await this.prisma.deezerAlbumCache.upsert({ where: { id }, create: { id, ...data }, update: data }).catch(() => undefined);
      }),
    );
    return map;
  }
}
