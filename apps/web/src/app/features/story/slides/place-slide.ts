import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { normalizePlaceId } from '@spotless/wrapped-core';
import type { ListeningPlaceId, WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { FitText } from '../../../ui/fit-text';
import { PLACE_VIDEOS } from './place-videos';

/**
 * "Your listening place": a full-bleed looping video of the place (Mixkit, Free License,
 * self-hosted under /places), darkened at the bottom for the text. Falls back to the
 * animated background when a place has no video, and to the still poster with reduced motion.
 */
@Component({
  selector: 'sl-place-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FitText],
  template: `
    @if (video(); as v) {
      <div class="media" aria-hidden="true">
        @if (reduceMotion()) {
          <img [src]="v.poster" alt="" />
        } @else {
          <video [src]="v.src" [poster]="v.poster" autoplay muted loop playsinline preload="auto" (canplay)="ready.set(true)" [class.ready]="ready()"></video>
        }
        <div class="shade"></div>
      </div>
    }
    <div class="copy" [class.on-video]="!!video()">
      <p class="display label rise-in" style="animation-delay: 0.2s">{{ 'story.place.label' | t }}</p>
      <h2 class="display headline rise-in" style="animation-delay: 0.35s" slFitText>{{ placeName() }}</h2>
      <p class="body rise-in" style="animation-delay: 0.6s">{{ placeBecause() }}</p>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
    }
    .media {
      position: absolute;
      inset: 0;
      overflow: hidden;
      background: var(--bg);
    }
    video,
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      animation: place-zoom 12s ease-out both;
    }
    video {
      opacity: 0;
      transition: opacity 0.6s ease;
    }
    video.ready {
      opacity: 1;
    }
    .shade {
      position: absolute;
      inset: 0;
      background:
        linear-gradient(to bottom, rgb(20 20 20 / 0.55) 0%, transparent 22%, transparent 42%, rgb(20 20 20 / 0.92) 78%),
        radial-gradient(120% 60% at 50% 100%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%);
    }
    .copy {
      position: absolute;
      left: 8cqw;
      right: 8cqw;
      bottom: 15cqh;
      display: flex;
      flex-direction: column;
      gap: 1.6cqh;
      text-align: center;
      align-items: center;
    }
    .copy.on-video {
      text-align: left;
      align-items: flex-start;
    }
    .label {
      font-size: clamp(13px, 4.2cqw, 22px);
    }
    .headline {
      font-size: clamp(22px, 8cqw, 42px);
      text-wrap: balance;
      overflow-wrap: normal;
    }
    .body {
      margin: 0;
      font-size: clamp(13px, 3.9cqw, 18px);
      line-height: 1.35;
      font-weight: 500;
      color: #fff;
    }
    @keyframes place-zoom {
      from {
        transform: scale(1.08);
      }
      to {
        transform: scale(1);
      }
    }
  `,
})
export class PlaceSlide {
  readonly data = input.required<WrappedData>();
  private readonly i18n = inject(I18n);
  protected readonly ready = signal(false);
  protected readonly reduceMotion = signal(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  private readonly placeId = computed<ListeningPlaceId | undefined>(() => normalizePlaceId(this.data().listeningPlace?.id));
  protected readonly video = computed(() => {
    const id = this.placeId();
    return id ? PLACE_VIDEOS[id] : undefined;
  });

  protected readonly placeName = computed(() => {
    const id = this.placeId();
    return id ? this.i18n.t(`story.place.names.${id}`) : '';
  });

  protected readonly placeBecause = computed(() => {
    const p = this.data().listeningPlace;
    if (!p) return '';
    const words = p.descriptors.map((d) => {
      const key = `story.place.descriptors.${d}`;
      const v = this.i18n.t(key);
      return v === key ? d : v;
    });
    const sep = this.i18n.lang() === 'es' ? ' y ' : ' and ';
    const d = words.length > 1 ? words.slice(0, -1).join(', ') + sep + words[words.length - 1] : (words[0] ?? '');
    return this.i18n.t('story.place.because', { d });
  });
}
