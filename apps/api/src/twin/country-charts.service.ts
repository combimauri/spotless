import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AudioTwin, WrappedData } from '@spotless/wrapped-core';
import { deezerPreviewUrl } from '../common/public-url';
import { Prisma } from '../generated/prisma/client';
import type { DeezerTrack } from '../metadata/deezer-match';
import { usableDeezerImage } from '../metadata/deezer-match';
import { DeezerClient } from '../metadata/deezer.client';
import { MetadataService } from '../metadata/metadata.service';
import { PrismaService } from '../prisma/prisma.service';
import { countryFromChartTitle } from './country-codes';
import { CountryProfile, RawChartTrack, buildCountryProfile, matchCountry } from './country-twin';

/** Official Deezer account that publishes "Top <country>" playlists. */
const DEEZER_CHARTS_USER = 637006841;
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
/** Album genres are looked up for the top N songs of each chart. */
const GENRE_TRACKS = 50;

/**
 * Keeps one listening profile per country (artists + genres from the official chart),
 * refreshed in the background once a day, and turns it into a country "sound twin".
 */
@Injectable()
export class CountryChartsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CountryChartsService.name);
  private cache: CountryProfile[] | null = null;
  private refreshing: Promise<void> | null = null;
  private timer?: ReturnType<typeof setInterval>;
  private startTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly deezer: DeezerClient,
    private readonly metadata: MetadataService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get<string>('COUNTRY_CHARTS') === 'off') return;
    // don't slow down startup; then re-check periodically
    this.startTimer = setTimeout(() => void this.refreshIfStale(), 15_000);
    this.timer = setInterval(() => void this.refreshIfStale(), CHECK_EVERY_MS);
  }

  onApplicationShutdown() {
    clearTimeout(this.startTimer);
    clearInterval(this.timer);
  }

  /** Country twin for a Wrapped, or undefined while charts aren't loaded yet. */
  async twinFor(data: WrappedData, ownCountry?: string): Promise<AudioTwin | undefined> {
    const match = matchCountry(data, await this.profiles(), ownCountry);
    if (!match) return undefined;
    const s = match.suggestion;
    return {
      country: match.profile.country,
      countryCode: match.profile.country,
      sharedArtists: match.sharedArtists,
      sharedGenre: match.sharedGenre,
      similarity: Math.round(match.similarity * 100) / 100,
      suggestion: s
        ? {
            title: s.title,
            artist: s.artist,
            artworkUrl: s.artworkUrl,
            previewUrl: s.hasPreview ? deezerPreviewUrl(this.config, s.deezerId) : undefined,
          }
        : undefined,
    };
  }

  async profiles(): Promise<CountryProfile[]> {
    if (this.cache) return this.cache;
    const rows = await this.prisma.countryChart.findMany({ select: { data: true } });
    this.cache = rows.map((r) => r.data as unknown as CountryProfile);
    return this.cache;
  }

  async refreshIfStale(): Promise<void> {
    const newest = await this.prisma.countryChart.findFirst({ orderBy: { updatedAt: 'desc' }, select: { updatedAt: true } });
    if (newest && Date.now() - newest.updatedAt.getTime() < STALE_AFTER_MS) return;
    await this.refreshAll();
  }

  refreshAll(): Promise<void> {
    this.refreshing ??= this.doRefresh().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  private async doRefresh(): Promise<void> {
    const started = Date.now();
    const lists = await this.deezer.get<{ data?: { id: number; title: string }[] }>(`/user/${DEEZER_CHARTS_USER}/playlists`, { limit: 200 });
    const charts = (lists?.data ?? [])
      .map((p) => ({ id: p.id, country: countryFromChartTitle(p.title) }))
      .filter((p): p is { id: number; country: string } => !!p.country);

    let ok = 0;
    for (const chart of charts) {
      try {
        const profile = await this.buildProfile(chart.country, chart.id);
        if (!profile.tracks.length) continue;
        const data = JSON.parse(JSON.stringify(profile)) as Prisma.InputJsonValue;
        await this.prisma.countryChart.upsert({
          where: { country: chart.country },
          create: { country: chart.country, playlistId: String(chart.id), data },
          update: { playlistId: String(chart.id), data },
        });
        ok++;
      } catch (err) {
        this.logger.warn(`Chart ${chart.country} failed: ${(err as Error).message}`);
      }
    }
    this.cache = null;
    this.logger.log(`Country charts refreshed: ${ok}/${charts.length} countries in ${Math.round((Date.now() - started) / 1000)}s`);
  }

  private async buildProfile(country: string, playlistId: number): Promise<CountryProfile> {
    const res = await this.deezer.get<{ tracks?: { data?: DeezerTrack[] } }>(`/playlist/${playlistId}`);
    const tracks = (res?.tracks?.data ?? []).filter((t) => t?.title && t.artist?.name).slice(0, 100);
    const raw: RawChartTrack[] = [];
    for (const [i, t] of tracks.entries()) {
      const album = i < GENRE_TRACKS && t.album?.id ? await this.metadata.albumInfo(t.album.id).catch(() => null) : null;
      raw.push({
        title: t.title_short ?? t.title,
        artist: t.artist.name,
        deezerId: t.id,
        hasPreview: !!t.preview,
        artworkUrl: usableDeezerImage(t.album?.cover_xl),
        genres: album?.genres ?? [],
      });
    }
    return buildCountryProfile(country, raw);
  }
}
