import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import type { ListKind } from './slides';

interface Row {
  key: string;
  name: string;
  sub?: string;
  value: number;
  months?: number[];
  peak?: number;
}

/** "Listening receipt": a dark table of the top 20 with a monthly bar chart per row. */
@Component({
  selector: 'sl-receipts-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { 'data-chrome': '', '(click)': 'onBackdrop($event)' },
  template: `
    <div class="sheet" role="dialog" aria-modal="true" [attr.aria-label]="title()" animate.enter="sheet-in">
      <div class="grab" aria-hidden="true"></div>
      <header>
        <h3 class="display">{{ title() }}</h3>
        <button type="button" class="round-btn" (click)="closed.emit()" [attr.aria-label]="'common.close' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>
      <ol>
        @for (r of rows(); track r.key; let i = $index) {
          <li>
            <button type="button" class="row" (click)="toggle(i)" [attr.aria-expanded]="open() === i">
              <span class="n">{{ i + 1 }}</span>
              <span class="name">
                <b>{{ r.name }}</b>
                @if (r.sub) {
                  <small>{{ r.sub }}</small>
                }
              </span>
              <span class="v">{{ kind() === 'genres' ? (r.value * 100).toFixed(1) + '%' : i18n.number(r.value) }}</span>
            </button>
            @if (open() === i && r.months) {
              <div class="chart" animate.enter="fade-in">
                <div class="bars">
                  @for (m of r.months; track $index; let mi = $index) {
                    <span class="bar" [class.peak]="mi === r.peak" [style.height.%]="(m / maxOf(r.months)) * 100"></span>
                  }
                </div>
                <div class="labels">
                  @for (l of monthLabels(); track $index) {
                    <span>{{ l.charAt(0) }}</span>
                  }
                </div>
                <p>{{ 'story.peakMonth' | t: { month: monthLong()[r.peak ?? 0] } }}</p>
              </div>
            }
          </li>
        }
      </ol>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 20;
      background: rgb(0 0 0 / 0.5);
      display: flex;
      align-items: flex-end;
    }
    .sheet {
      width: 100%;
      max-height: 82%;
      overflow: auto;
      background: #121212;
      border-radius: 18px 18px 0 0;
      padding: 8px 16px 28px;
      color: #fff;
      overscroll-behavior: contain;
    }
    .sheet-in {
      animation: sheet-in 0.45s var(--ease-out) both;
    }
    @keyframes sheet-in {
      from { transform: translateY(100%); }
    }
    .grab {
      width: 40px;
      height: 4px;
      border-radius: 2px;
      background: rgb(255 255 255 / 0.3);
      margin: 4px auto 10px;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 8px;
      h3 { font-size: 18px; color: var(--accent); }
    }
    ol { list-style: none; margin: 0; padding: 0; }
    li { border-bottom: 1px solid rgb(255 255 255 / 0.08); }
    .row {
      width: 100%;
      display: grid;
      grid-template-columns: 28px 1fr auto;
      gap: 10px;
      align-items: center;
      padding: 10px 0;
      text-align: left;
    }
    .n { color: var(--ink-faint); font-variant-numeric: tabular-nums; font-size: 13px; }
    .name { display: flex; flex-direction: column; min-width: 0; }
    .name b, .name small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .name b { font-size: 14px; }
    .name small { color: var(--ink-dim); font-size: 12px; }
    .v { font-variant-numeric: tabular-nums; font-weight: 700; font-size: 13px; }
    .chart { padding: 4px 0 14px 38px; }
    .bars { display: flex; align-items: flex-end; gap: 4px; height: 70px; }
    .bar { flex: 1; background: rgb(255 255 255 / 0.25); border-radius: 3px 3px 0 0; min-height: 3px; }
    .bar.peak { background: var(--accent); }
    .labels { display: flex; gap: 4px; margin-top: 4px; }
    .labels span { flex: 1; text-align: center; font-size: 10px; color: var(--ink-faint); }
    .chart p { margin: 8px 0 0; font-size: 12px; color: var(--ink-dim); }
  `,
})
export class ReceiptsSheet {
  readonly kind = input.required<ListKind>();
  readonly data = input.required<WrappedData>();
  readonly closed = output<void>();
  protected readonly i18n = inject(I18n);
  protected readonly open = signal<number | null>(0);

  protected readonly monthLabels = computed(() => this.i18n.raw<string[]>('common.months'));
  protected readonly monthLong = computed(() => this.i18n.raw<string[]>('common.monthsLong'));

  protected readonly title = computed(() => {
    const what: Record<ListKind, string> = {
      tracks: this.i18n.t('story.songs.title'),
      artists: this.i18n.t('story.artists.title'),
      albums: this.i18n.t('story.albums.title'),
      genres: this.i18n.t('story.genres.title'),
    };
    return this.i18n.t('story.receiptsTitle', { what: what[this.kind()].toLowerCase() });
  });

  protected readonly rows = computed<Row[]>(() => {
    const d = this.data();
    switch (this.kind()) {
      case 'tracks':
        return d.topTracks.map((t) => ({ key: t.key, name: t.title, sub: t.artist, value: t.plays, months: t.months, peak: t.peakMonth }));
      case 'artists':
        return d.topArtists.map((a) => ({ key: a.key, name: a.name, value: a.plays, months: a.months, peak: a.peakMonth }));
      case 'albums':
        return d.topAlbums.map((a) => ({ key: a.key, name: a.title, sub: a.artist, value: a.plays, months: a.months, peak: a.peakMonth }));
      case 'genres':
        return d.topGenres.map((g) => ({ key: g.name, name: g.name, value: g.share }));
    }
  });

  protected maxOf(values: number[]) {
    return Math.max(1, ...values);
  }

  protected toggle(i: number) {
    this.open.update((o) => (o === i ? null : i));
  }

  protected onBackdrop(e: MouseEvent) {
    if (e.target === e.currentTarget) this.closed.emit();
  }
}
