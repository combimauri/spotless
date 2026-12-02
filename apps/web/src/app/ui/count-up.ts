import { DestroyRef, Directive, ElementRef, effect, inject, input } from '@angular/core';
import { I18n } from '../core/i18n/i18n';

/** Animates a number from 0 to the target with an ease-out curve. */
@Directive({ selector: '[slCountUp]' })
export class CountUp {
  readonly slCountUp = input.required<number>();
  readonly duration = input(1800);
  readonly delay = input(250);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const i18n = inject(I18n);
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const target = this.slCountUp();
      const duration = this.duration();
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      if (reduce) {
        el.textContent = i18n.number(target);
        return;
      }
      el.textContent = i18n.number(0);
      timer = setTimeout(() => {
        const t0 = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, (now - t0) / duration);
          const e = 1 - Math.pow(1 - k, 4);
          el.textContent = i18n.number(Math.round(target * e));
          if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      }, this.delay());
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    });
  }
}
