import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { generatedCover } from '../core/demo-data';

/** Cover / artist photo with a generated fallback when the image is missing or fails. */
@Component({
  selector: 'sl-artwork',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.round]': 'round()' },
  template: `<img [src]="src()" [alt]="alt()" crossorigin="anonymous" loading="eager" decoding="async" draggable="false" (error)="failed.set(true)" />`,
  styles: `
    :host {
      display: block;
      aspect-ratio: 1;
      overflow: hidden;
      background: #2a2a2a;
      border-radius: var(--art-radius, 4px);
    }
    :host(.round) {
      border-radius: 50%;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
})
export class Artwork {
  readonly url = input<string | undefined>();
  readonly alt = input('');
  readonly seed = input<string | number>(0);
  readonly round = input(false);
  protected readonly failed = signal(false);

  protected readonly src = computed(() => {
    const u = this.url();
    if (u && !this.failed()) return u;
    const s = this.seed();
    const n = typeof s === 'number' ? s : [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    return generatedCover(n, this.round());
  });
}
