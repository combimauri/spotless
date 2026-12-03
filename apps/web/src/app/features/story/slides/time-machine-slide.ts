import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { TimeMachineYear, WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { Artwork } from '../../../ui/artwork';

const YEAR_COLORS = ['var(--coral)', 'var(--aqua)', 'var(--amber)', 'var(--lavender)', 'var(--lime)', 'var(--teal)'];
const SWIPE_PX = 50;

/**
 * Time machine: one page per past year, oldest first. Swipe sideways (or use the year
 * strip at the bottom) to travel between years; each one has its own colour, its #1
 * artist and song, and how much you listened.
 */
@Component({
  selector: 'sl-time-machine-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork],
  host: { '[style.--year-color]': 'color()' },
  template: `
    <div class="wrap">
      @if (year(); as y) {
        <div
          class="panel"
          [class.dragging]="dx() !== 0"
          [style.--dx]="dx() + 'px'"
          (pointerdown)="down($event)"
          (pointermove)="move($event)"
          (pointerup)="up()"
          (pointercancel)="up()"
        >
          @for (k of [y.year]; track k) {
            <div class="page" [class.from-left]="back()">
              @if (sel() === 0) {
                <p class="eyebrow">{{ 'story.timeMachine.first' | t }}</p>
              }
              <h2 class="num big">{{ y.year }}</h2>
              <div class="art">
                @if (y.topArtist; as a) {
                  <sl-artwork class="artist" [url]="a.imageUrl" [seed]="a.name" [round]="true" [alt]="a.name" />
                }
                @if (y.topTrack; as t) {
                  <sl-artwork class="track" [class.solo]="!y.topArtist" [url]="t.artworkUrl" [seed]="t.title" [alt]="t.title" />
                }
              </div>
              <p class="line">{{ line(y) }}</p>
              <p class="mins"><b class="num">{{ i18n.number(y.minutes) }}</b> {{ 'story.minutes.unit' | t }}</p>
            </div>
          }
        </div>
        <button type="button" class="round-btn nav prev" (click)="go(sel() - 1)" [disabled]="sel() === 0" [attr.aria-label]="'story.timeMachine.prev' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
        </button>
        <button type="button" class="round-btn nav next" (click)="go(sel() + 1)" [disabled]="sel() === years().length - 1" [attr.aria-label]="'story.timeMachine.next' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
        </button>
      }
      <div #strip class="strip" role="tablist" data-interactive>
        @for (y of years(); track y.year; let i = $index) {
          <button type="button" role="tab" class="chip" [class.on]="i === sel()" [attr.aria-selected]="i === sel()" (click)="go(i)">
            {{ y.year }}
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      color: var(--year-color);
      transition: color 0.4s;
    }
    .wrap {
      position: absolute;
      inset: 13cqh 0 14cqh;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .panel {
      position: relative;
      flex: 1;
      min-height: 0;
      width: 100%;
      padding: 0 9cqw;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: grab;
      transform: translateX(var(--dx, 0px));
      transition: transform 0.35s var(--ease-out);
      &.dragging {
        transition: none;
        cursor: grabbing;
      }
    }
    .page {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.6cqh;
      width: 100%;
      text-align: center;
      animation: page-in 0.55s var(--ease-out) both;
      &.from-left {
        animation-name: page-in-left;
      }
    }
    @keyframes page-in {
      from {
        opacity: 0;
        transform: translateX(18cqw);
      }
    }
    @keyframes page-in-left {
      from {
        opacity: 0;
        transform: translateX(-18cqw);
      }
    }
    .eyebrow {
      margin: 0;
      font-weight: 700;
      font-size: clamp(12px, 3.8cqw, 17px);
      color: #fff;
    }
    .big {
      margin: 0;
      font-size: clamp(48px, 20cqw, 110px);
      line-height: 0.9;
    }
    .art {
      position: relative;
      width: 52cqw;
      height: 44cqw;
      margin: 1cqh 0;
    }
    .artist {
      position: absolute;
      left: 0;
      top: 0;
      width: 40cqw;
      box-shadow: 0 0 0 3px var(--year-color), 0 18px 40px rgb(0 0 0 / 0.5);
    }
    .track {
      position: absolute;
      right: 0;
      bottom: 0;
      width: 22cqw;
      box-shadow: 0 12px 30px rgb(0 0 0 / 0.55);
      &.solo {
        left: 50%;
        top: 0;
        right: auto;
        width: 40cqw;
        translate: -50% 0;
      }
    }
    .line {
      margin: 0;
      color: #fff;
      font-weight: 600;
      font-size: clamp(13px, 3.9cqw, 18px);
      line-height: 1.4;
      text-wrap: balance;
    }
    .mins {
      margin: 0;
      font-size: clamp(12px, 3.6cqw, 16px);
      font-weight: 600;
      color: var(--ink-dim);
      b {
        color: var(--year-color);
        font-size: 1.25em;
      }
    }
    .nav {
      position: absolute;
      top: 40%;
      display: none;
      &.prev {
        left: 3cqw;
      }
      &.next {
        right: 3cqw;
      }
      &:disabled {
        opacity: 0;
        pointer-events: none;
      }
      svg {
        width: 18px;
        height: 18px;
      }
    }
    @media (hover: hover) and (pointer: fine) {
      .nav {
        display: grid;
      }
    }
    /* year strip: scrolls sideways, keeps the selected year in the middle */
    .strip {
      flex: none;
      width: 100%;
      display: flex;
      gap: 8px;
      overflow-x: auto;
      padding: 1.4cqh 40cqw 0;
      scrollbar-width: none;
      &::-webkit-scrollbar {
        display: none;
      }
    }
    .chip {
      flex: none;
      padding: 6px 13px;
      border-radius: 999px;
      color: #fff;
      opacity: 0.6;
      font-weight: 700;
      font-size: 13px;
      transition:
        background 0.3s,
        color 0.3s,
        opacity 0.3s;
    }
    .chip.on {
      opacity: 1;
      background: var(--year-color);
      color: #111;
    }
  `,
})
export class TimeMachineSlide {
  readonly data = input.required<WrappedData>();
  protected readonly i18n = inject(I18n);
  private readonly strip = viewChild<ElementRef<HTMLElement>>('strip');
  protected readonly years = computed(() => this.data().timeMachine);
  protected readonly sel = signal(0);
  /** Last move went to an earlier year: the page slides in from the left. */
  protected readonly back = signal(false);
  protected readonly dx = signal(0);
  protected readonly year = computed(() => this.years()[this.sel()]);
  protected readonly color = computed(() => YEAR_COLORS[this.sel() % YEAR_COLORS.length]);
  private startX: number | null = null;

  constructor() {
    // keep the selected year centred in the strip
    effect(() => {
      const i = this.sel();
      untracked(() => {
        const strip = this.strip()?.nativeElement;
        const chip = strip?.children[i] as HTMLElement | undefined;
        if (strip && chip) strip.scrollTo({ left: chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
      });
    });
  }

  protected go(i: number) {
    if (i < 0 || i >= this.years().length || i === this.sel()) return;
    this.back.set(i < this.sel());
    this.sel.set(i);
  }

  protected line(y: TimeMachineYear): string {
    const a = y.topArtist?.name;
    const t = y.topTrack;
    if (a && t) return this.i18n.t('story.timeMachine.line', { year: y.year, artist: a, title: t.title, by: t.artist });
    if (a) return this.i18n.t('story.timeMachine.lineArtist', { year: y.year, artist: a });
    if (t) return this.i18n.t('story.timeMachine.lineTrack', { year: y.year, title: t.title, by: t.artist });
    return '';
  }

  protected down(e: PointerEvent) {
    this.startX = e.clientX;
  }

  protected move(e: PointerEvent) {
    if (this.startX === null) return;
    const dx = e.clientX - this.startX;
    if (Math.abs(dx) > 8) this.dx.set(dx * 0.6);
  }

  protected up() {
    const dx = this.dx();
    this.startX = null;
    this.dx.set(0);
    if (dx <= -SWIPE_PX * 0.6) this.go(this.sel() + 1);
    else if (dx >= SWIPE_PX * 0.6) this.go(this.sel() - 1);
  }
}
