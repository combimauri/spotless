import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { Artwork } from '../../../ui/artwork';
import { FitText } from '../../../ui/fit-text';

/** Album "crate": a tilted stack of covers you flick through, from #5 up to #1. */
@Component({
  selector: 'sl-crate-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, Artwork, FitText],
  template: `
    <div class="wrap">
      <button type="button" class="stack" [attr.aria-label]="'story.albums.swipe' | t" (pointerdown)="down($event)" (pointerup)="up($event)" (click)="advance()">
        @for (al of order(); track al.key; let i = $index) {
          <div
            class="card"
            [class.gone]="i < pos()"
            [style.z-index]="100 - i"
            [style.--i]="i - pos()"
            [style.--tilt]="tilts[i % tilts.length] + 'deg'"
          >
            <sl-artwork [url]="al.artworkUrl" [seed]="al.key" [alt]="al.title" />
          </div>
        }
      </button>
      @if (current(); as al) {
        <div class="caption" [attr.data-k]="al.key">
          <p class="display label rise-in">{{ 'story.albums.top' | t: { rank: al.rank } }}</p>
          <h2 class="display title rise-in" style="animation-delay: 0.1s" slFitText>{{ al.title }}</h2>
          <p class="sub rise-in" style="animation-delay: 0.2s">{{ al.artist }}</p>
          @if (data().dataKind === 'measured') {
            <p class="sub dim rise-in" style="animation-delay: 0.3s">{{ 'story.albums.minutes' | t: { n: al.minutes } }}</p>
          }
        </div>
      }
      @if (pos() < order().length - 1) {
        <p class="swipe fade-in">← {{ 'story.albums.swipe' | t }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
    }
    .wrap {
      position: absolute;
      inset: 13cqh 8cqw 15cqh;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3cqh;
    }
    .stack {
      position: relative;
      width: 62cqw;
      aspect-ratio: 1;
      margin-top: 2cqh;
      display: block;
      padding: 0;
      cursor: grab;
      touch-action: pan-y;
    }
    .card {
      position: absolute;
      inset: 0;
      box-shadow: 0 16px 40px rgb(0 0 0 / 0.55);
      transform: translate(calc(var(--i) * 3.2cqw), calc(var(--i) * -2.2cqw)) rotate(calc(var(--tilt) * min(var(--i), 1)))
        scale(calc(1 - var(--i) * 0.045));
      transition:
        transform 0.55s var(--ease-out),
        opacity 0.45s;
    }
    .card.gone {
      transform: translate(-120cqw, 6cqh) rotate(-24deg);
      opacity: 0;
      pointer-events: none;
    }
    .caption {
      text-align: center;
      display: flex;
      flex-direction: column;
      gap: 0.8cqh;
      width: 100%;
    }
    .label {
      font-size: clamp(13px, 4.2cqw, 20px);
    }
    .title {
      font-size: clamp(20px, 7.4cqw, 38px);
      overflow-wrap: normal;
    }
    .sub {
      margin: 0;
      font-weight: 600;
      font-size: clamp(13px, 3.9cqw, 18px);
      color: #fff;
    }
    .dim {
      color: var(--ink-dim);
      font-weight: 500;
    }
    .swipe {
      margin: auto 0 0;
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-dim);
    }
  `,
})
export class CrateSlide {
  readonly data = input.required<WrappedData>();
  /** Tapped after the last album: move on to the next story. */
  readonly done = output<void>();
  protected readonly i18n = inject(I18n);
  protected readonly tilts = [-4, 5, -7, 3, 6];
  /** #5 on top so the reveal ends on #1. */
  protected readonly order = computed(() => this.data().topAlbums.slice(0, 5).reverse());
  protected readonly pos = signal(0);
  protected readonly current = computed(() => this.order()[this.pos()]);
  private startX = 0;
  private swiped = false;

  protected down(e: PointerEvent) {
    this.startX = e.clientX;
    this.swiped = false;
  }
  protected up(e: PointerEvent) {
    if (Math.abs(e.clientX - this.startX) > 30) {
      this.swiped = true;
      this.advance(true);
    }
  }
  protected advance(fromSwipe = false) {
    if (!fromSwipe && this.swiped) return;
    if (this.pos() >= this.order().length - 1) {
      if (!fromSwipe) this.done.emit();
      return;
    }
    this.pos.update((p) => p + 1);
  }
}
