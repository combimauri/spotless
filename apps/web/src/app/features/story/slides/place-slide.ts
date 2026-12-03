import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { normalizePlaceId } from '@spotless/wrapped-core';
import type { ListeningPlaceId, WrappedData } from '@spotless/wrapped-core';
import type { RankedTrack } from '@spotless/wrapped-core';
import { AudioPlayer } from '../../../core/audio-player';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { Artwork } from '../../../ui/artwork';
import { FitText } from '../../../ui/fit-text';
import { PLACE_VIDEOS } from './place-videos';

/** Where your songs float in the scene, in % of the (wider than the screen) video. One is in view, the rest you find by looking around. */
const SPOTS = [
  { x: 50, y: 30 },
  { x: 21, y: 42 },
  { x: 79, y: 36 },
];

/**
 * "Your listening place": a looping video of the place (Mixkit, Free License, self-hosted
 * under /places), wider than the screen so you can drag to look around. A few of your top
 * songs float in the scene; tap one to play it. Falls back to the animated background when
 * a place has no video, and to the still poster with reduced motion.
 */
@Component({
  selector: 'sl-place-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FitText, Artwork],
  template: `
    @if (video(); as v) {
      <div
        #media
        class="media"
        [class.dragging]="dragging()"
        [style.--pan]="pan() + 'px'"
        (pointerdown)="panDown($event)"
        (pointermove)="panMove($event)"
        (pointerup)="panEnd()"
        (pointercancel)="panEnd()"
      >
        <div class="scene" [class.peek]="!looked()" aria-hidden="true">
          @if (reduceMotion()) {
            <img [src]="v.poster" alt="" />
          } @else {
            <video [src]="v.src" [poster]="v.poster" autoplay muted loop playsinline preload="auto" (canplay)="ready.set(true)" [class.ready]="ready()"></video>
          }
        </div>
        <div class="shade"></div>
        <!-- songs live in the scene: same pan as the video, above the shade -->
        <div class="scene chips" [class.peek]="!looked()">
          @for (t of chips(); track t.key; let i = $index) {
            <button
              type="button"
              class="chip"
              [class.on]="audio.current()?.title === t.title"
              [style.left.%]="spots[i].x"
              [style.top.%]="spots[i].y"
              [style.animation-delay]="0.9 + i * 0.35 + 's'"
              (click)="play(t)"
              [attr.aria-label]="t.title + ' · ' + t.artist"
            >
              <sl-artwork class="thumb" [url]="t.artworkUrl" [seed]="t.key" />
              <span class="meta">
                <span class="t">{{ t.title }}</span>
                <span class="a">{{ t.artist }}</span>
              </span>
            </button>
          }
        </div>
        @if (!looked()) {
          <p class="look fade-in" style="animation-delay: 1.4s">
            ← <span class="touch">{{ 'story.place.look' | t }}</span><span class="mouse">{{ 'story.place.lookMouse' | t }}</span> →
          </p>
        }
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
      cursor: grab;
      &.dragging {
        cursor: grabbing;
      }
    }
    /* the scene keeps the video's 16:9 shape at full height, so most of it is off to the sides */
    .scene {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 50%;
      aspect-ratio: 16 / 9;
      height: 100%;
      transform: translateX(calc(-50% + var(--pan, 0px)));
      transition: transform 0.5s var(--ease-out);
    }
    .dragging .scene {
      transition: none;
    }
    /* before you look around, the scene glances left and right once to show it can */
    .scene.peek {
      animation: peek 2.6s 1.6s ease-in-out both;
    }
    @keyframes peek {
      0%,
      100% {
        translate: 0 0;
      }
      30% {
        translate: 7cqw 0;
      }
      70% {
        translate: -7cqw 0;
      }
    }
    video,
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      animation: place-zoom 12s ease-out both;
    }
    .chips {
      pointer-events: none;
    }
    .chip {
      position: absolute;
      translate: -50% -50%;
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: 46cqw;
      padding: 6px 12px 6px 6px;
      border-radius: 10px;
      background: rgb(20 20 20 / 0.6);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      box-shadow:
        0 10px 30px rgb(0 0 0 / 0.45),
        inset 0 0 0 1px color-mix(in srgb, var(--accent) 55%, transparent);
      color: #fff;
      text-align: left;
      pointer-events: auto;
      animation:
        chip-in 0.6s var(--ease-spring) both,
        bob 4s ease-in-out infinite;
      transition: box-shadow 0.3s;
    }
    .chip:nth-child(2) {
      animation-duration: 0.6s, 4.6s;
    }
    .chip.on {
      box-shadow:
        0 10px 30px rgb(0 0 0 / 0.45),
        inset 0 0 0 2px var(--accent),
        0 0 26px color-mix(in srgb, var(--accent) 50%, transparent);
    }
    .thumb {
      width: 34px;
      flex: none;
      --art-radius: 6px;
    }
    .meta {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .t,
    .a {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .t {
      font-size: 12px;
      font-weight: 800;
    }
    .a {
      font-size: 11px;
      opacity: 0.75;
    }
    @keyframes chip-in {
      from {
        opacity: 0;
        scale: 0.6;
      }
    }
    @keyframes bob {
      0%,
      100% {
        transform: translateY(0);
      }
      50% {
        transform: translateY(-6px);
      }
    }
    .look {
      position: absolute;
      left: 0;
      right: 0;
      top: 46%;
      margin: 0;
      text-align: center;
      font-size: 12px;
      font-weight: 700;
      color: #fff;
      text-shadow: 0 1px 8px rgb(0 0 0 / 0.7);
      pointer-events: none;
    }
    .mouse {
      display: none;
    }
    @media (hover: hover) and (pointer: fine) {
      .touch {
        display: none;
      }
      .mouse {
        display: inline;
      }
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
      pointer-events: none;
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
  protected readonly audio = inject(AudioPlayer);
  private readonly media = viewChild<ElementRef<HTMLElement>>('media');
  protected readonly spots = SPOTS;

  /** Horizontal offset of the scene (px); 0 = centred. */
  protected readonly pan = signal(0);
  protected readonly dragging = signal(false);
  /** Set after the first look around: hides the hint and the glance animation. */
  protected readonly looked = signal(false);
  private drag: { x: number; pan: number; max: number } | null = null;

  /** Your top songs with artwork, floating in the scene. */
  protected readonly chips = computed(() => this.data().topTracks.filter((t) => t.artworkUrl).slice(0, SPOTS.length));

  protected panDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('button')) return;
    const el = this.media()?.nativeElement;
    const scene = el?.querySelector<HTMLElement>('.scene');
    if (!el || !scene) return;
    this.drag = { x: e.clientX, pan: this.pan(), max: Math.max(0, (scene.offsetWidth - el.offsetWidth) / 2) };
  }

  protected panMove(e: PointerEvent) {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x;
    if (!this.dragging() && Math.abs(dx) < 8) return;
    this.dragging.set(true);
    this.looked.set(true);
    const { pan, max } = this.drag;
    this.pan.set(Math.max(-max, Math.min(max, pan + dx)));
  }

  protected panEnd() {
    this.drag = null;
    this.dragging.set(false);
  }

  protected play(t: RankedTrack) {
    if (t.previewUrl) this.audio.play({ url: t.previewUrl, title: t.title, artist: t.artist });
  }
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
