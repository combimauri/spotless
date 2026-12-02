import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Spotless mark: a round badge with a four-point sparkle ("spotless" = sparkling clean).
 * Deliberately unrelated to any streaming service's logo.
 */
@Component({
  selector: 'sl-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.--logo-size.px]': 'size()', '[class.mono]': 'mono()' },
  template: `
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="31" class="disc" />
      <path
        class="spark"
        d="M32 11c1.7 10.6 10.4 19.3 21 21-10.6 1.7-19.3 10.4-21 21-1.7-10.6-10.4-19.3-21-21 10.6-1.7 19.3-10.4 21-21z"
      />
    </svg>
    @if (wordmark()) {
      <span class="word">Spotless</span>
    }
    <span class="sr-only">Spotless</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: calc(var(--logo-size) * 0.32);
      color: var(--logo-color, currentColor);
    }
    svg {
      width: var(--logo-size);
      height: var(--logo-size);
      flex: none;
    }
    .disc {
      fill: currentColor;
    }
    .spark {
      fill: var(--logo-ink, #1f1f1f);
    }
    .word {
      font-family: var(--font-display);
      font-stretch: 130%;
      font-weight: 800;
      font-size: calc(var(--logo-size) * 0.62);
      letter-spacing: -0.02em;
    }
  `,
})
export class Logo {
  readonly size = input(28);
  readonly wordmark = input(false);
  readonly mono = input(false);
}
