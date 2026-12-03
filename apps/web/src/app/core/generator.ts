import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { buildManualWrapped, buildRankedWrapped, buildWrapped, metadataRequestForRanked } from '@spotless/wrapped-core';
import type { DetectedFile, ManualInput, MetadataResponse, Play, PlaySource, RankedInput, WrappedData } from '@spotless/wrapped-core';
import { Api, PlaylistErrorCode, PlaylistImport } from './api';
import { MyWraps } from './my-wraps';
import { Session } from './session';
import type { WorkerIn, WorkerOut } from './worker-protocol';

export type GenStep = 'idle' | 'reading' | 'counting' | 'enriching' | 'building' | 'saving' | 'done' | 'error';

export interface GenState {
  step: GenStep;
  /** 0-1 progress within the current step, when known. */
  progress?: number;
  detail?: string;
  error?: string;
  /** i18n key for the error message. */
  errorKey?: string;
  years?: number[];
  detected?: DetectedFile[];
  /** Playlist mode: how many songs we recognized. */
  playlist?: { title: string; matched: number; total: number };
  warnings?: string[];
}

const PROVIDER_SOURCE: Record<PlaylistImport['provider'], PlaySource> = {
  youtube: 'youtube-music',
  apple: 'apple-music',
  deezer: 'deezer',
};

type Source = { kind: 'files'; files: File[] } | { kind: 'plays'; plays: Play[] };

/**
 * Orchestrates: source -> worker (parse + aggregate) -> API metadata ->
 * buildWrapped -> API save -> session -> /wrapped.
 */
@Injectable({ providedIn: 'root' })
export class Generator {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly mine = inject(MyWraps);
  private readonly router = inject(Router);

  readonly state = signal<GenState>({ step: 'idle' });
  readonly year = new Date().getFullYear();

  private displayName?: string;
  private lastSource?: Source;
  private abort?: AbortController;

  async fromFiles(files: File[], displayName?: string, year?: number) {
    this.displayName = displayName?.trim() || undefined;
    await this.run({ kind: 'files', files }, year);
  }

  /** Re-run the last source for another year. */
  async retryYear(year: number) {
    if (this.lastSource) await this.run(this.lastSource, year);
  }

  cancel() {
    this.abort?.abort();
    this.state.set({ step: 'idle' });
  }

  /** Playlist mode: YouTube Music Recap, Apple Music Replay, Deezer playlist… */
  async fromPlaylist(url: string, displayName: string | undefined, hoursPerDay: number) {
    this.abort?.abort();
    this.state.set({ step: 'reading' });
    await this.router.navigate(['/generating']);
    try {
      const pl: PlaylistImport = await this.api.importPlaylist(url);
      const input: RankedInput = {
        year: pl.year,
        displayName: displayName?.trim() || undefined,
        source: PROVIDER_SOURCE[pl.provider],
        playlistTitle: pl.title || undefined,
        hoursPerDay,
        tracks: pl.tracks.map((t) => ({
          title: t.title,
          artist: t.artist,
          album: t.album,
          artworkUrl: t.artworkUrl,
          previewUrl: t.previewUrl,
          durationMs: t.durationMs,
        })),
      };
      const summary = { title: pl.title, matched: pl.matched, total: pl.total };
      this.state.set({ step: 'enriching', playlist: summary });
      let meta: MetadataResponse = { tracks: {}, artists: {} };
      try {
        meta = await this.api.metadata(metadataRequestForRanked(input));
      } catch (err) {
        console.warn('metadata unavailable, continuing without artist photos', err);
      }
      this.state.set({ step: 'building', playlist: summary });
      await this.finish(buildRankedWrapped(input, meta));
    } catch (err) {
      this.fail(err);
    }
  }

  async fromManual(input: ManualInput) {
    this.state.set({ step: 'building' });
    try {
      const data = buildManualWrapped(input);
      await this.finish(data);
    } catch (err) {
      this.fail(err);
    }
  }

  private async run(source: Source, year?: number) {
    this.abort?.abort();
    this.abort = new AbortController();
    this.lastSource = source;
    this.state.set({ step: 'reading', progress: 0 });
    await this.router.navigate(['/generating']);

    try {
      let msg: WorkerIn;
      if (source.kind === 'files') {
        const files = await Promise.all(source.files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) })));
        msg = { type: 'files', files, year, preferredYear: this.year };
      } else {
        msg = { type: 'plays', plays: source.plays, year, preferredYear: this.year };
      }

      const result = await this.inWorker(msg);
      if (!result.current || result.totalPlays === 0 || !result.request) {
        this.state.set({ step: 'error', errorKey: 'generating.empty', years: result.years, detected: result.detected, warnings: result.warnings });
        return;
      }

      this.state.set({ step: 'enriching', years: result.years, detected: result.detected, warnings: result.warnings });
      let meta: MetadataResponse = { tracks: {}, artists: {} };
      try {
        meta = await this.api.metadata(result.request);
      } catch (err) {
        console.warn('metadata unavailable, continuing without artwork', err);
      }

      this.state.update((s) => ({ ...s, step: 'building' }));
      const data = buildWrapped(result.current, meta, { displayName: this.displayName, previousYears: result.previous });
      await this.finish(data);
    } catch (err) {
      if (err === 'aborted') return;
      this.fail(err);
    }
  }

  private async finish(data: WrappedData) {
    this.state.update((s) => ({ ...s, step: 'saving' }));
    try {
      const saved = await this.api.saveWrap(data, true, browserCountry());
      this.session.set({ data: saved.data, slug: saved.slug, deleteToken: saved.deleteToken });
      // the device's previous Wrapped (same year) was replaced on the server
      await this.mine.refresh();
    } catch (err) {
      console.warn('could not save wrap; showing it locally only', err);
      this.session.set({ data });
    }
    this.state.set({ step: 'done' });
    await this.router.navigate(['/wrapped']);
  }

  private fail(err: unknown) {
    const code = typeof err === 'string' ? (err as PlaylistErrorCode) : undefined;
    this.state.set({
      step: 'error',
      errorKey: code ? `playlist.errors.${code}` : 'generating.error',
      error: err instanceof Error ? err.message : undefined,
    });
  }

  private inWorker(msg: WorkerIn): Promise<Extract<WorkerOut, { type: 'result' }>> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./wrapped.worker', import.meta.url), { type: 'module' });
      this.abort?.signal.addEventListener('abort', () => {
        worker.terminate();
        reject('aborted');
      });
      worker.onmessage = ({ data }: MessageEvent<WorkerOut>) => {
        if (data.type === 'progress') {
          this.state.update((s) => ({ ...s, step: data.stage, progress: data.total ? data.done / data.total : undefined, detail: data.file }));
        } else if (data.type === 'result') {
          worker.terminate();
          resolve(data);
        } else {
          worker.terminate();
          reject(new Error(data.message));
        }
      };
      worker.onerror = (e) => {
        worker.terminate();
        reject(new Error(e.message));
      };
      worker.postMessage(msg);
    });
  }
}

/** Region of the browser locale ("es-BO" → "BO"); undefined when the locale has none. */
export function browserCountry(): string | undefined {
  const langs = globalThis.navigator?.languages?.length ? navigator.languages : [globalThis.navigator?.language ?? ''];
  for (const l of langs) {
    const region = l.split('-')[1];
    if (region && /^[A-Za-z]{2}$/.test(region)) return region.toUpperCase();
  }
  return undefined;
}
