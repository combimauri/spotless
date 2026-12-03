import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { MetadataRequest, MetadataResponse, WrappedData } from '@spotless/wrapped-core';

export interface SavedWrap {
  slug: string;
  deleteToken: string;
  /** Previous Wrapped of this device (same year) that the new one replaced. */
  replaced?: string[];
  data: WrappedData;
}

export interface SearchArtist {
  id: string | number;
  name: string;
  imageUrl?: string;
}
export interface SearchTrack {
  id: string | number;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  durationMs?: number;
  releaseYear?: number;
}
export interface SearchAlbum {
  id: string | number;
  title: string;
  artist: string;
  artworkUrl?: string;
  releaseYear?: number;
}
export type SearchType = 'artist' | 'track' | 'album';
export type SearchResult<T extends SearchType> = T extends 'artist' ? SearchArtist : T extends 'track' ? SearchTrack : SearchAlbum;

/** A Wrapped created from this device (anonymous device cookie, no login). */
export interface DeviceWrap {
  slug: string;
  year: number;
  createdAt: string;
  minutes: number;
  dataKind: 'measured' | 'ranked' | 'declared';
  playlistTitle?: string;
  topArtist?: { name: string; imageUrl?: string };
}

export interface PlaylistTrack {
  rank: number;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  durationMs?: number;
  matched: boolean;
}

export interface PlaylistImport {
  provider: 'youtube' | 'apple' | 'deezer';
  title: string;
  year: number;
  total: number;
  matched: number;
  tracks: PlaylistTrack[];
}

export type PlaylistErrorCode = 'unsupported_url' | 'playlist_not_found' | 'playlist_empty' | 'playlist_unavailable' | 'unknown';

/** Thin client for the Spotless API (proxied at /api in dev). */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  /** Metadata in chunks the API accepts (≤200 tracks, ≤80 artists). */
  async metadata(req: MetadataRequest): Promise<MetadataResponse> {
    const out: MetadataResponse = { tracks: {}, artists: {} };
    const chunks = Math.max(Math.ceil(req.tracks.length / 200), Math.ceil(req.artists.length / 80), 1);
    for (let i = 0; i < chunks; i++) {
      const part: MetadataRequest = {
        tracks: req.tracks.slice(i * 200, (i + 1) * 200),
        artists: req.artists.slice(i * 80, (i + 1) * 80),
      };
      const res = await firstValueFrom(this.http.post<MetadataResponse & { incomplete?: boolean }>('/api/metadata', part));
      Object.assign(out.tracks, res.tracks);
      Object.assign(out.artists, res.artists);
    }
    return out;
  }

  async search<T extends SearchType>(type: T, q: string, limit = 6): Promise<SearchResult<T>[]> {
    const res = await firstValueFrom(
      this.http.get<{ results: SearchResult<T>[] }>('/api/search', { params: { type, q, limit } }),
    );
    return res.results;
  }

  /** `country` (ISO alpha-2, from the browser locale) lets the API pick a twin in another country. */
  saveWrap(data: WrappedData, twinOptIn = true, country?: string): Promise<SavedWrap> {
    return firstValueFrom(
      this.http.post<SavedWrap>('/api/wraps', { data, twinOptIn, ...(country ? { country } : {}) }, { withCredentials: true }),
    );
  }

  getWrap(slug: string): Promise<{ slug: string; data: WrappedData; createdAt: string }> {
    return firstValueFrom(this.http.get<{ slug: string; data: WrappedData; createdAt: string }>(`/api/wraps/${encodeURIComponent(slug)}`));
  }

  deleteWrap(slug: string, deleteToken?: string): Promise<unknown> {
    return firstValueFrom(
      this.http.delete(`/api/wraps/${encodeURIComponent(slug)}`, {
        headers: deleteToken ? { 'x-delete-token': deleteToken } : {},
        withCredentials: true,
      }),
    );
  }

  stats(year: number): Promise<{ year: number; usersCount: number }> {
    return firstValueFrom(this.http.get<{ year: number; usersCount: number }>('/api/stats', { params: { year } }));
  }

  /** This device's Wrapped (the API identifies the device with an httpOnly cookie). */
  deviceWraps(): Promise<DeviceWrap[]> {
    return firstValueFrom(this.http.get<DeviceWrap[]>('/api/device/wraps', { withCredentials: true }));
  }

  /** Public share link (server renders Open Graph tags, then redirects to /w/:slug). */
  shareUrl(slug: string): string {
    return `${location.origin}/s/${slug}`;
  }

  /** Read a public playlist link and match its songs (can take ~20 s the first time). */
  async importPlaylist(url: string): Promise<PlaylistImport> {
    try {
      return await firstValueFrom(this.http.post<PlaylistImport>('/api/playlist', { url }));
    } catch (err) {
      const code = (err as { error?: { error?: string } })?.error?.error;
      throw (code ?? 'unknown') as PlaylistErrorCode;
    }
  }
}
