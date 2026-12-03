import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/**
 * Shrinks the font size until no word overflows the element's width, so long words
 * ("Alternative", "Chemical", album titles…) wrap between words instead of being
 * split mid-word. Re-fits when the text, the element size or the web fonts change.
 */
@Directive({ selector: '[slFitText]' })
export class FitText {
  /** Smallest allowed size, as a fraction of the CSS font size. */
  readonly fitMin = input(0.5);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let frame = 0;

    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.fontSize = '';
        const base = parseFloat(getComputedStyle(el).fontSize);
        if (!base || !el.clientWidth) return;
        const min = base * this.fitMin();
        let size = base;
        // scrollWidth > clientWidth means a single word is wider than the box
        while (el.scrollWidth > el.clientWidth + 1 && size > min) {
          size = Math.max(min, size - Math.max(0.5, size * 0.04));
          el.style.fontSize = `${size}px`;
        }
      });
    };

    const resize = new ResizeObserver(fit);
    const mutations = new MutationObserver(fit);
    afterNextRender(() => {
      resize.observe(el);
      mutations.observe(el, { childList: true, characterData: true, subtree: true });
      fit();
      document.fonts?.ready.then(fit);
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
    });
  }
}
