import { ChangeDetectionStrategy, Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { TranslatePipe } from '../../../core/i18n/i18n';
import { ArtistCardView } from './artist-card';

/**
 * Your top 5 artists as a binder: the collected cards in a swipeable row (#1 first),
 * with the ranking underneath. Tap the card in the middle to turn it over.
 */
@Component({
  selector: 'sl-artist-binder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ArtistCardView],
  template: `
    <div class="wrap">
      <h2 class="display title rise-in">{{ 'story.artists.title' | t }}</h2>

      <div class="viewport rise-in" style="animation-delay: 0.1s" data-interactive>
        <div #row class="row" (scroll)="onScroll()">
          @for (c of cards(); track c.artistKey; let i = $index) {
            <div class="slot" [class.active]="i === active()">
              <button type="button" class="card-btn" (click)="tap(i)" [attr.aria-label]="c.name">
                <sl-artist-card [card]="c" [flipped]="flippedKey() === c.artistKey" />
              </button>
            </div>
          }
        </div>
        <button type="button" class="round-btn nav prev" data-chrome (click)="select(active() - 1)" [disabled]="active() === 0" [attr.aria-label]="'story.summary.prevCard' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
        </button>
        <button type="button" class="round-btn nav next" data-chrome (click)="select(active() + 1)" [disabled]="active() === cards().length - 1" [attr.aria-label]="'story.summary.nextCard' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
        </button>
      </div>

      <div class="dots" aria-hidden="true">
        @for (c of cards(); track c.artistKey; let i = $index) {
          <i [class.on]="i === active()"></i>
        }
      </div>

      <ol class="names">
        @for (c of cards(); track c.artistKey; let i = $index) {
          <li class="rise-in" [class.on]="i === active()" [style.animation-delay]="0.25 + i * 0.07 + 's'">
            <button type="button" (click)="select(i)"><span class="rank">{{ c.rank }}</span>{{ c.name }}</button>
          </li>
        }
      </ol>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
    }
    .wrap {
      position: absolute;
      inset: 11cqh 0 13cqh;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.6cqh;
    }
    .title {
      margin: 0;
      font-size: clamp(18px, 6.4cqw, 34px);
      color: #fff;
      text-shadow: 0 2px 18px rgb(0 0 0 / 0.55);
    }
    .viewport {
      position: relative;
      width: 100%;
      flex: 1;
      min-height: 0;
    }
    .row {
      height: 100%;
      display: flex;
      gap: 4cqw;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      padding: 1cqh 24cqw;
      scrollbar-width: none;
      &::-webkit-scrollbar {
        display: none;
      }
    }
    .slot {
      flex: none;
      height: 100%;
      aspect-ratio: 0.66;
      max-width: 52cqw;
      scroll-snap-align: center;
      display: flex;
      align-items: center;
      transform: scale(0.88);
      opacity: 0.55;
      transition:
        transform 0.35s var(--ease-out),
        opacity 0.35s;
      &.active {
        transform: none;
        opacity: 1;
      }
    }
    .card-btn {
      display: block;
      width: 100%;
      aspect-ratio: 0.66;
      padding: 0;
      cursor: pointer;
      sl-artist-card {
        width: 100%;
        height: 100%;
      }
    }
    .nav {
      position: absolute;
      top: 50%;
      translate: 0 -50%;
      display: none;
      &.prev {
        left: 4cqw;
      }
      &.next {
        right: 4cqw;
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
    .dots {
      display: flex;
      gap: 6px;
      i {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: rgb(255 255 255 / 0.25);
        transition: background 0.3s;
      }
      i.on {
        background: var(--accent);
      }
    }
    .names {
      list-style: none;
      margin: 0;
      padding: 0 8cqw;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.6cqh 4cqw;
      button {
        font-family: var(--font-display);
        font-weight: 800;
        font-size: clamp(12px, 3.6cqw, 17px);
        color: var(--ink-dim);
        transition: color 0.25s;
      }
      li.on button {
        color: #fff;
      }
      .rank {
        margin-right: 5px;
        color: var(--accent);
      }
    }
  `,
})
export class ArtistBinder {
  readonly data = input.required<WrappedData>();
  private readonly row = viewChild.required<ElementRef<HTMLElement>>('row');

  /** #1 first. */
  protected readonly cards = computed(() => [...this.data().artistCards].sort((a, b) => a.rank - b.rank));
  protected readonly active = signal(0);
  protected readonly flippedKey = signal<string | null>(null);

  private step(el: HTMLElement): number {
    const slot = el.firstElementChild as HTMLElement | null;
    return slot ? slot.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0') : 0;
  }

  protected onScroll() {
    const el = this.row().nativeElement;
    const step = this.step(el);
    if (!step) return;
    const i = Math.max(0, Math.min(this.cards().length - 1, Math.round(el.scrollLeft / step)));
    if (i !== this.active()) {
      this.active.set(i);
      this.flippedKey.set(null);
    }
  }

  /** Middle card: turn it over. Side card: bring it to the middle. */
  protected tap(i: number) {
    if (i === this.active()) {
      const key = this.cards()[i].artistKey;
      this.flippedKey.update((k) => (k === key ? null : key));
    } else {
      this.select(i);
    }
  }

  protected select(i: number) {
    if (i < 0 || i >= this.cards().length) return;
    const el = this.row().nativeElement;
    el.scrollTo({ left: i * this.step(el), behavior: 'smooth' });
  }
}
