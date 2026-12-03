import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { minutesTier } from '@spotless/wrapped-core';
import { I18n } from '../../../core/i18n/i18n';

/** Tier boundaries (same as minutesTier in wrapped-core): the count stops briefly at each one it passes. */
const STEPS = [300, 1_000, 5_000, 20_000, 80_000];
const START_MS = 250;
const STEP_MS = 620;
const HOLD_MS = 300;
const LAST_MS = 1000;

/** How long the staged count runs for a given total (the story waits this long before showing Next). */
export function minutesCountMs(target: number): number {
  return START_MS + STEPS.filter((s) => s < target).length * (STEP_MS + HOLD_MS) + LAST_MS;
}

/**
 * Minutes listened, counted up in stages: the number pauses at every tier it reaches
 * and the word above it levels up, until it lands on your total.
 */
@Component({
  selector: 'sl-minutes-count',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (w of word(); track w) {
      <p class="display tier level-up">{{ w }}</p>
    }
    <p class="num minutes-num" [class.bump]="bump()" aria-hidden="true">{{ shown() }}</p>
    <span class="sr-only">{{ i18n.number(minutes()) }}</span>
  `,
  styles: `
    :host {
      display: contents;
    }
    .tier {
      margin: 0;
      font-size: clamp(14px, 4.4cqw, 22px);
      min-height: 1.2em;
    }
    .minutes-num {
      margin: 0;
      font-size: clamp(44px, 19cqw, 110px);
      font-variant-numeric: tabular-nums;
      transition: transform 0.25s var(--ease-spring);
    }
    .minutes-num.bump {
      transform: scale(1.06);
    }
    .level-up {
      animation: level-up 0.45s var(--ease-spring) both;
    }
    @keyframes level-up {
      from {
        opacity: 0;
        transform: translateY(40%) scale(0.9);
      }
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class MinutesCount {
  readonly minutes = input.required<number>();
  protected readonly i18n = inject(I18n);

  private readonly value = signal(0);
  protected readonly bump = signal(false);
  protected readonly shown = computed(() => this.i18n.number(this.value()));
  /** Wrapped in an array so each new tier word re-mounts and replays its entrance. */
  protected readonly word = computed(() => [this.i18n.raw<string[]>('story.minutes.tiers')[minutesTier(this.value())]]);

  constructor() {
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    });

    queueMicrotask(() => {
      const target = this.minutes();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.value.set(target);
        return;
      }
      const stops = [...STEPS.filter((s) => s < target), target];
      const tween = (from: number, to: number, ms: number, last: boolean, then: () => void) => {
        const t0 = performance.now();
        const frame = (now: number) => {
          const k = Math.min(1, (now - t0) / ms);
          const e = last ? 1 - Math.pow(1 - k, 4) : k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          this.value.set(Math.round(from + (to - from) * e));
          if (k < 1) raf = requestAnimationFrame(frame);
          else then();
        };
        raf = requestAnimationFrame(frame);
      };
      const run = (i: number, from: number) => {
        const last = i === stops.length - 1;
        tween(from, stops[i], last ? LAST_MS : STEP_MS, last, () => {
          this.bump.set(true);
          timer = setTimeout(() => {
            this.bump.set(false);
            if (!last) run(i + 1, stops[i]);
          }, last ? 250 : HOLD_MS);
        });
      };
      timer = setTimeout(() => run(0, 0), START_MS);
    });
  }
}
