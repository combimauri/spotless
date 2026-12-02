import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SoundStatusId } from '@spotless/wrapped-core';

/**
 * Original iridescent "chrome" icons for each relationship status.
 * Pure SVG: a shared holographic gradient + specular highlight, gently floating.
 */
@Component({
  selector: 'sl-status-art',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="holo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#f4f1ff" />
          <stop offset=".22" stop-color="#a1a2f7" />
          <stop offset=".45" stop-color="#aff4f6" />
          <stop offset=".62" stop-color="#f7948b" />
          <stop offset=".8" stop-color="#cded74" />
          <stop offset="1" stop-color="#4a3896" />
          <animateTransform attributeName="gradientTransform" type="rotate" values="0 .5 .5;360 .5 .5" dur="9s" repeatCount="indefinite" />
        </linearGradient>
        <radialGradient id="shine" cx=".35" cy=".3" r=".5">
          <stop offset="0" stop-color="#fff" stop-opacity=".95" />
          <stop offset="1" stop-color="#fff" stop-opacity="0" />
        </radialGradient>
        <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g filter="url(#glow)" class="float">
        @switch (status()) {
          @case ('married') {
            <!-- two interlocked rings -->
            <circle cx="78" cy="104" r="42" fill="none" stroke="url(#holo)" stroke-width="16" />
            <circle cx="122" cy="104" r="42" fill="none" stroke="url(#holo)" stroke-width="16" />
            <path d="M112 66 l10 -16 l10 16 l-10 8z" fill="url(#holo)" />
          }
          @case ('love-triangle') {
            <path d="M100 30 L170 150 L30 150 Z" fill="none" stroke="url(#holo)" stroke-width="12" stroke-linejoin="round" />
            <path d="M100 52 c-6-10-22-8-22 6 0 12 22 24 22 24s22-12 22-24c0-14-16-16-22-6z" fill="url(#holo)" />
            <path d="M58 140 c-5-8-18-6-18 5 0 9 18 19 18 19s18-10 18-19c0-11-13-13-18-5z" fill="url(#holo)" />
            <path d="M142 140 c-5-8-18-6-18 5 0 9 18 19 18 19s18-10 18-19c0-11-13-13-18-5z" fill="url(#holo)" />
          }
          @case ('single') {
            <!-- a single balloon heart with string -->
            <path d="M100 150 c-30-22-58-44-58-74 0-22 16-36 34-36 12 0 20 6 24 14 4-8 12-14 24-14 18 0 34 14 34 36 0 30-28 52-58 74z" fill="url(#holo)" />
            <path d="M100 150 q-10 18 4 34" fill="none" stroke="url(#holo)" stroke-width="4" stroke-linecap="round" />
          }
          @case ('long-distance') {
            <!-- two hearts and a dotted flight path -->
            <path d="M52 132 c-14-10-28-22-28-36 0-10 8-17 16-17 6 0 10 3 12 7 2-4 6-7 12-7 8 0 16 7 16 17 0 14-14 26-28 36z" fill="url(#holo)" />
            <path d="M148 92 c-14-10-28-22-28-36 0-10 8-17 16-17 6 0 10 3 12 7 2-4 6-7 12-7 8 0 16 7 16 17 0 14-14 26-28 36z" fill="url(#holo)" />
            <path d="M58 150 Q110 170 150 112" fill="none" stroke="url(#holo)" stroke-width="5" stroke-dasharray="2 10" stroke-linecap="round" />
          }
          @case ('open-relationship') {
            <!-- an open padlock -->
            <rect x="48" y="92" width="104" height="80" rx="18" fill="url(#holo)" />
            <path d="M74 92 V66 a30 30 0 0 1 60 0 V58" fill="none" stroke="url(#holo)" stroke-width="14" stroke-linecap="round" />
            <circle cx="100" cy="128" r="10" fill="#1f1f1f" opacity=".55" />
          }
          @default {
            <!-- tangled knot -->
            <path d="M40 100 C40 40 160 40 160 100 C160 160 60 160 70 110 C80 60 150 70 130 120 C110 170 40 150 40 100Z" fill="none" stroke="url(#holo)" stroke-width="13" stroke-linecap="round" />
          }
        }
        <ellipse cx="78" cy="62" rx="40" ry="24" fill="url(#shine)" opacity=".55" />
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .float {
      transform-origin: 50% 50%;
      animation: float 5s ease-in-out infinite;
    }
    @keyframes float {
      0%,
      100% {
        transform: translateY(0) rotate(-3deg);
      }
      50% {
        transform: translateY(-6px) rotate(3deg);
      }
    }
  `,
})
export class StatusArt {
  readonly status = input.required<SoundStatusId>();
}
