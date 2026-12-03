import { ChangeDetectionStrategy, Component, OnDestroy, computed, inject, input, output, signal } from '@angular/core';
import type { RankedTrack, WrappedData } from '@spotless/wrapped-core';
import { AudioPlayer } from '../../../core/audio-player';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { Artwork } from '../../../ui/artwork';
import { FitText } from '../../../ui/fit-text';

/** Grid slots (col, row) on a 4×4 board, shuffled so the top 5 don't cluster in one corner. */
const SLOTS: [number, number][] = [
  [1, 1], [3, 2], [0, 3], [2, 0], [0, 1], [3, 0], [1, 3], [2, 2],
  [0, 0], [3, 3], [1, 0], [2, 3], [0, 2], [3, 1], [1, 2], [2, 1],
];
const GRID = 4;
/** How long the cover board stays up before the next song is pulled out of it. */
const BOARD_MS = 1100;

type FactKind = 'peak' | 'early' | 'late' | 'months' | 'minutes' | 'plays';

/**
 * Top songs countdown, #5 → #1. Each step shows a board of your top covers, then
 * pulls the next song out of it into a card with one fact about how you played it.
 * Tap to skip the board / go to the next song; after #1 the story moves on.
 */
@Component({
  selector: 'sl-song-countdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork, FitText],
  template: `
    <button type="button" class="wrap" (click)="tap()" [attr.aria-label]="hint() | t">
      <div class="board" [class.out]="phase() === 'card'" aria-hidden="true">
        @for (t of board(); track t.key; let i = $index) {
          <span
            class="tile"
            [class.pick]="t.key === current()?.key"
            [style.--x]="slot(i)[0]"
            [style.--y]="slot(i)[1]"
            [style.animation-delay]="i * 0.03 + 's'"
          >
            <sl-artwork [url]="t.artworkUrl" [seed]="t.key" />
          </span>
        }
      </div>

      @if (phase() === 'card' && current(); as t) {
        <div class="card" [class.first]="t.rank === 1" [attr.data-k]="t.key" [style.--fx]="from()[0]" [style.--fy]="from()[1]">
          <sl-artwork class="cover" [url]="t.artworkUrl" [seed]="t.key" [alt]="t.title" />
        </div>
        <div class="caption" aria-live="polite" [attr.data-k]="t.key">
          <p class="display rank rise-in" style="animation-delay: 0.25s">
            {{ (t.rank === 1 ? 'story.songs.topLabel' : 'story.songs.rank') | t: { rank: t.rank } }}
          </p>
          <h2 class="display title rise-in" style="animation-delay: 0.35s" slFitText>{{ t.title }}</h2>
          <p class="artist rise-in" style="animation-delay: 0.42s">{{ t.artist }}</p>
          @if (fact(); as f) {
            <p class="fact rise-in" style="animation-delay: 0.55s">{{ f }}</p>
          }
        </div>
      }

      <p class="hint fade-in" style="animation-delay: 1.2s">{{ hint() | t }}</p>
    </button>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
    }
    .wrap {
      position: absolute;
      inset: 12cqh 0 13cqh;
      width: 100%;
      display: block;
      padding: 0;
      cursor: pointer;
      text-align: center;
    }

    /* ---- board of covers */
    .board {
      --tile: 17cqw;
      --gap: 3cqw;
      position: absolute;
      left: 50%;
      top: 0;
      width: calc(var(--tile) * 4 + var(--gap) * 3);
      aspect-ratio: 1;
      translate: -50% 0;
      transition: opacity 0.45s, filter 0.45s;
    }
    .board.out {
      opacity: 0.16;
      filter: blur(2px);
    }
    .tile {
      position: absolute;
      left: calc(var(--x) * (var(--tile) + var(--gap)));
      top: calc(var(--y) * (var(--tile) + var(--gap)));
      width: var(--tile);
      aspect-ratio: 1;
      opacity: 0.4;
      box-shadow: 0 8px 20px rgb(0 0 0 / 0.4);
      animation: tile-in 0.5s var(--ease-out) both;
      transition: opacity 0.3s, transform 0.3s;
    }
    .tile.pick {
      opacity: 1;
      transform: scale(1.12);
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .board.out .tile.pick {
      opacity: 0;
    }
    @keyframes tile-in {
      from {
        opacity: 0;
        transform: scale(0.7);
      }
    }

    /* ---- pulled-out card: flies from its tile to the middle of the board */
    .card {
      --size: 54cqw;
      position: absolute;
      left: 50%;
      top: calc((17cqw * 4 + 3cqw * 3 - var(--size)) / 2);
      width: var(--size);
      margin-left: calc(var(--size) / -2);
      aspect-ratio: 1;
      box-shadow: 0 24px 60px rgb(0 0 0 / 0.6);
      animation: pull 0.7s var(--ease-out) both;
    }
    .card.first {
      --size: 64cqw;
      box-shadow:
        0 24px 60px rgb(0 0 0 / 0.6),
        0 0 0 3px var(--accent),
        0 0 60px color-mix(in srgb, var(--accent) 45%, transparent);
    }
    .cover {
      width: 100%;
      height: 100%;
    }
    @keyframes pull {
      from {
        /* --fx/--fy: tile centre relative to the card centre, in units of one board step */
        transform: translate(calc(var(--fx) * 20cqw), calc(var(--fy) * 20cqw)) scale(0.32);
        opacity: 0.6;
      }
    }

    /* ---- caption */
    .caption {
      position: absolute;
      left: 8cqw;
      right: 8cqw;
      top: calc(17cqw * 4 + 3cqw * 3 + 3cqh);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.8cqh;
    }
    .rank {
      margin: 0;
      font-size: clamp(13px, 4.2cqw, 22px);
      color: var(--accent);
    }
    .title {
      margin: 0;
      width: 100%;
      font-size: clamp(22px, 8.4cqw, 44px);
      overflow-wrap: normal;
    }
    .artist {
      margin: 0;
      font-size: clamp(13px, 4cqw, 18px);
      font-weight: 700;
    }
    .fact {
      margin: 0.8cqh 0 0;
      font-size: clamp(12px, 3.6cqw, 16px);
      line-height: 1.4;
      color: var(--ink-dim);
      text-wrap: balance;
    }
    .hint {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      margin: 0;
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-dim);
    }
  `,
})
export class SongCountdown implements OnDestroy {
  readonly data = input.required<WrappedData>();
  /** Tapped after #1: move on to the next story. */
  readonly done = output<void>();

  private readonly i18n = inject(I18n);
  private readonly audio = inject(AudioPlayer);

  /** #5 → #1 (or fewer when the top is shorter). */
  protected readonly order = computed<RankedTrack[]>(() => this.data().topTracks.slice(0, 5).reverse());
  /** Covers on the board: your top 16, in rank order (slot positions do the shuffling). */
  protected readonly board = computed(() => this.data().topTracks.slice(0, SLOTS.length));
  protected readonly pos = signal(0);
  protected readonly phase = signal<'board' | 'card'>('board');
  protected readonly current = computed(() => this.order()[this.pos()]);

  /** Where the current song's tile sits relative to the board centre, in board steps. */
  protected readonly from = computed(() => {
    const i = this.board().findIndex((t) => t.key === this.current()?.key);
    const [x, y] = this.slot(Math.max(0, i));
    const mid = (GRID - 1) / 2;
    return [x - mid, y - mid];
  });

  /** One fact per song, never the same kind twice in the countdown. */
  private readonly facts = computed(() => {
    const d = this.data();
    const out = new Map<string, string>();
    if (d.dataKind !== 'measured') return out;
    const used = new Set<FactKind>();
    for (const t of this.order()) {
      const kinds = this.factKinds(t, d.year);
      const kind = kinds.find((k) => !used.has(k)) ?? 'plays';
      used.add(kind);
      out.set(t.key, this.factText(kind, t, d.year));
    }
    return out;
  });
  protected readonly fact = computed(() => {
    const t = this.current();
    return t ? this.facts().get(t.key) : undefined;
  });

  protected readonly hint = computed(() => {
    if (this.phase() === 'board') return 'story.songs.countdownWait';
    return this.pos() < this.order().length - 1 ? 'story.songs.countdownNext' : 'story.songs.countdownEnd';
  });

  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.startStep();
  }

  ngOnDestroy() {
    clearTimeout(this.timer);
  }

  protected slot(i: number): [number, number] {
    return SLOTS[i % SLOTS.length];
  }

  protected tap() {
    if (this.phase() === 'board') {
      this.reveal();
      return;
    }
    if (this.pos() < this.order().length - 1) {
      this.pos.update((p) => p + 1);
      this.startStep();
    } else {
      this.done.emit();
    }
  }

  private startStep() {
    clearTimeout(this.timer);
    this.phase.set('board');
    this.timer = setTimeout(() => this.reveal(), BOARD_MS);
  }

  private reveal() {
    clearTimeout(this.timer);
    this.phase.set('card');
    const t = this.current();
    if (t?.previewUrl) this.audio.play({ url: t.previewUrl, title: t.title, artist: t.artist });
  }

  private factKinds(t: RankedTrack, year: number): FactKind[] {
    const kinds: FactKind[] = [];
    const peakPlays = t.months[t.peakMonth] ?? 0;
    if (t.plays >= 6 && peakPlays / t.plays >= 0.35) kinds.push('peak');
    if (t.firstPlayedAt) {
      const day = (t.firstPlayedAt - Date.UTC(year, 0, 1)) / 86_400_000;
      if (day >= 0 && day < 45) kinds.push('early');
      else if (day >= 240) kinds.push('late');
    }
    if (t.months.filter((m) => m > 0).length >= 8) kinds.push('months');
    if (t.minutes >= 30) kinds.push('minutes');
    kinds.push('plays');
    return kinds;
  }

  private factText(kind: FactKind, t: RankedTrack, year: number): string {
    const month = (m: number) => this.i18n.date(Date.UTC(year, m, 15), { month: 'long' });
    switch (kind) {
      case 'peak':
        return this.i18n.t('story.songs.facts.peak', { month: month(t.peakMonth), n: t.months[t.peakMonth] });
      case 'early':
        return this.i18n.t('story.songs.facts.early', { date: this.i18n.date(t.firstPlayedAt) });
      case 'late':
        return this.i18n.t('story.songs.facts.late', { date: this.i18n.date(t.firstPlayedAt) });
      case 'months':
        return this.i18n.t('story.songs.facts.months', { n: t.months.filter((m) => m > 0).length });
      case 'minutes':
        return this.i18n.t('story.songs.facts.minutes', { n: t.minutes, plays: t.plays });
      default:
        return this.i18n.t('story.songs.facts.plays', { n: t.plays });
    }
  }
}
