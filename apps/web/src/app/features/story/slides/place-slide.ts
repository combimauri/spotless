import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { normalizePlaceId } from '@spotless/wrapped-core';
import type { ListeningPlaceId, RankedTrack, WrappedData } from '@spotless/wrapped-core';
import { AudioPlayer } from '../../../core/audio-player';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { Artwork } from '../../../ui/artwork';
import { FitText } from '../../../ui/fit-text';
import { PLACE_SCENES, SceneEffect } from './place-scenes';

/** Small seeded random so each place always gets the same dust, embers and twinkles. */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

interface Particle {
  x: number;
  y: number;
  /** Animation duration and delay, seconds. */
  dur: number;
  delay: number;
  /** Sideways drift, % of the scene width. */
  drift: number;
  size: number;
}

/**
 * "Your listening place": a photo of the place, wider than the screen so you can drag to
 * look around, with light effects that keep it alive (lamps breathing, rain on the
 * window, embers, dust). Your top songs hide in spots of the scene: tap a marker to find
 * the song and play it.
 */
@Component({
  selector: 'sl-place-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FitText, Artwork],
  template: `
    @if (scene(); as sc) {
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
        <div class="scene" [class.peek]="!looked()" [style.aspect-ratio]="sc.ratio" aria-hidden="true">
          <div class="world" [class.sway]="sc.sway">
            <img class="photo" [src]="sc.src" alt="" (load)="ready.set(true)" [class.ready]="ready()" />
            @for (fx of sc.effects; track $index) {
              @switch (fx.kind) {
                @case ('glow') {
                  <i class="glow" [class.flicker]="glowOf(fx).flicker" [style.left.%]="glowOf(fx).x" [style.top.%]="glowOf(fx).y" [style.width.%]="glowOf(fx).size" [style.--c]="glowOf(fx).color" [style.animation-delay]="-$index * 0.7 + 's'"></i>
                }
                @case ('rain') {
                  @let b = rainBox(fx);
                  <i class="rain" [style.left.%]="b[0]" [style.top.%]="b[1]" [style.width.%]="b[2] - b[0]" [style.height.%]="b[3] - b[1]"></i>
                }
                @case ('sweep') {
                  <i class="sweep"></i>
                }
                @case ('beams') {
                  @for (r of beams; track r) {
                    <i class="beam" [style.left.%]="r.x" [style.--c]="beamColor(fx)" [style.animation-delay]="r.delay + 's'" [style.--from]="r.from + 'deg'" [style.--to]="r.to + 'deg'"></i>
                  }
                }
              }
            }
            @for (p of dust(); track $index) {
              <i class="mote" [style.left.%]="p.x" [style.top.%]="p.y" [style.--size]="p.size + 'px'" [style.--drift]="p.drift + '%'" [style.animation-duration]="p.dur + 's'" [style.animation-delay]="p.delay + 's'"></i>
            }
            @for (p of embers(); track $index) {
              <i class="ember" [style.left.%]="p.x" [style.top.%]="p.y" [style.--size]="p.size + 'px'" [style.--drift]="p.drift + '%'" [style.animation-duration]="p.dur + 's'" [style.animation-delay]="p.delay + 's'"></i>
            }
            @for (p of steam(); track $index) {
              <i class="steam" [style.left.%]="p.x" [style.top.%]="p.y" [style.--drift]="p.drift + '%'" [style.animation-duration]="p.dur + 's'" [style.animation-delay]="p.delay + 's'"></i>
            }
            @for (p of twinkles(); track $index) {
              <i class="twinkle" [style.left.%]="p.x" [style.top.%]="p.y" [style.--size]="p.size + 'px'" [style.animation-duration]="p.dur + 's'" [style.animation-delay]="p.delay + 's'"></i>
            }
          </div>
        </div>
        <div class="shade"></div>
        <!-- the songs live in the scene: same pan as the photo, above the shade -->
        <div class="scene spots" [class.peek]="!looked()" [style.aspect-ratio]="sc.ratio">
          @for (t of songs(); track t.key; let i = $index) {
            @let pos = sc.spots[i];
            <button
              type="button"
              class="spot"
              [class.found]="found().has(t.key)"
              [class.playing]="playingKey() === t.key"
              [style.left.%]="pos.x"
              [style.top.%]="pos.y"
              [style.animation-delay]="0.8 + i * 0.25 + 's'"
              (click)="find(t)"
              [attr.aria-label]="found().has(t.key) ? t.title + ' · ' + t.artist : ('story.place.hidden' | t)"
            >
              @if (found().has(t.key)) {
                <span class="chip">
                  <sl-artwork class="thumb" [url]="t.artworkUrl" [seed]="t.key" />
                  <span class="meta">
                    <span class="t">{{ t.title }}</span>
                    <span class="a">{{ t.artist }}</span>
                  </span>
                </span>
              } @else {
                <span class="marker">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5a2.5 2.5 0 11-2-2.45V5l11-2v11.5a2.5 2.5 0 11-2-2.45V6.6l-7 1.27z" fill="currentColor" /></svg>
                </span>
              }
            </button>
          }
        </div>

        <p class="found-count fade-in" style="animation-delay: 0.6s">{{ progress() }}</p>
        @if (!looked()) {
          <p class="look fade-in" data-chrome style="animation-delay: 1.6s">
            ← <span class="touch">{{ 'story.place.look' | t }}</span><span class="mouse">{{ 'story.place.lookMouse' | t }}</span> →
          </p>
        }
      </div>
    }
    <div class="copy" [class.on-photo]="!!scene()">
      <p class="display label rise-in" style="animation-delay: 0.2s">{{ 'story.place.label' | t }}</p>
      <h2 class="display headline rise-in" style="animation-delay: 0.35s" slFitText>{{ placeName() }}</h2>
      <p class="body rise-in" style="animation-delay: 0.6s">{{ placeBecause() }}</p>
      @if (scene(); as sc) {
        <a class="credit fade-in" style="animation-delay: 1s" [href]="sc.credit.url" target="_blank" rel="noopener">
          {{ 'story.place.photo' | t }}: {{ sc.credit.author }} · {{ sc.credit.license }}
        </a>
      }
    </div>
  `,
  styleUrl: './place-slide.scss',
})
export class PlaceSlide {
  readonly data = input.required<WrappedData>();
  private readonly i18n = inject(I18n);
  private readonly audio = inject(AudioPlayer);
  private readonly media = viewChild<ElementRef<HTMLElement>>('media');

  protected readonly ready = signal(false);
  /** Horizontal offset of the scene (px); 0 = centred. */
  protected readonly pan = signal(0);
  protected readonly dragging = signal(false);
  /** Set after the first look around: hides the hint and the glance animation. */
  protected readonly looked = signal(false);
  protected readonly found = signal<ReadonlySet<string>>(new Set());
  private drag: { x: number; pan: number; max: number } | null = null;

  private readonly placeId = computed<ListeningPlaceId | undefined>(() => normalizePlaceId(this.data().listeningPlace?.id));
  protected readonly scene = computed(() => {
    const id = this.placeId();
    return id ? PLACE_SCENES[id] : undefined;
  });

  /** Your top songs with artwork, one per hiding spot. */
  protected readonly songs = computed(() => {
    const spots = this.scene()?.spots.length ?? 0;
    return this.data().topTracks.filter((t) => t.artworkUrl).slice(0, spots);
  });

  protected readonly playingKey = computed(() => {
    const now = this.audio.current();
    return this.songs().find((t) => now?.title === t.title && now.artist === t.artist)?.key;
  });

  protected readonly progress = computed(() => {
    const total = this.songs().length;
    const n = this.found().size;
    if (!n) return this.i18n.t('story.place.find', { n: total });
    if (n < total) return this.i18n.t('story.place.found', { n, total });
    return this.i18n.t('story.place.allFound');
  });

  /* ---- particles, seeded per place so every visit looks the same */
  private readonly rand = computed(() => seeded(this.placeId() ?? 'place'));
  private effect<K extends SceneEffect['kind']>(kind: K) {
    return (this.scene()?.effects ?? []).filter((e): e is Extract<SceneEffect, { kind: K }> => e.kind === kind);
  }
  protected readonly dust = computed<Particle[]>(() => {
    const r = this.rand();
    return this.effect('dust').flatMap((e) =>
      Array.from({ length: e.count ?? 12 }, () => ({ x: r() * 100, y: 15 + r() * 70, dur: 9 + r() * 8, delay: -r() * 12, drift: (r() - 0.5) * 6, size: 2 + r() * 3 })),
    );
  });
  protected readonly embers = computed<Particle[]>(() => {
    const r = this.rand();
    return this.effect('embers').flatMap((e) =>
      Array.from({ length: 16 }, () => ({ x: e.x + (r() - 0.5) * 8, y: e.y + r() * 10, dur: 2.4 + r() * 2.2, delay: -r() * 4, drift: (r() - 0.5) * 10, size: 2 + r() * 3 })),
    );
  });
  protected readonly steam = computed<Particle[]>(() => {
    const r = this.rand();
    return this.effect('steam').flatMap((e) => Array.from({ length: 4 }, (_, i) => ({ x: e.x, y: e.y, dur: 4 + r() * 2, delay: -i * 1.2, drift: (r() - 0.5) * 4, size: 0 })));
  });
  protected readonly twinkles = computed<Particle[]>(() => {
    const r = this.rand();
    return this.effect('twinkle').flatMap((e) => e.points.map(([x, y]) => ({ x, y, dur: 1.6 + r() * 2.4, delay: -r() * 3, drift: 0, size: 3 + r() * 3 })));
  });
  protected readonly beams = [
    { x: 22, from: -14, to: 10, delay: 0 },
    { x: 50, from: 12, to: -12, delay: -2 },
    { x: 78, from: -8, to: 16, delay: -4 },
  ];

  /* ---- template helpers (narrow the effect union) */
  protected glowOf(fx: SceneEffect) {
    return fx as Extract<SceneEffect, { kind: 'glow' }>;
  }
  protected rainBox(fx: SceneEffect): [number, number, number, number] {
    return (fx as Extract<SceneEffect, { kind: 'rain' }>).box ?? [0, 0, 100, 100];
  }
  protected beamColor(fx: SceneEffect) {
    return (fx as Extract<SceneEffect, { kind: 'beams' }>).color;
  }

  constructor() {
    // start looking at the scene's focus point, so a hiding spot is in view
    afterNextRender(() => {
      const sc = this.scene();
      const el = this.media()?.nativeElement;
      const scene = el?.querySelector<HTMLElement>('.scene');
      if (!sc || !el || !scene) return;
      const max = Math.max(0, (scene.offsetWidth - el.offsetWidth) / 2);
      const want = ((50 - sc.focus) / 100) * scene.offsetWidth;
      this.pan.set(Math.max(-max, Math.min(max, want)));
    });
  }

  protected find(t: RankedTrack) {
    if (!this.found().has(t.key)) this.found.update((s) => new Set(s).add(t.key));
    if (t.previewUrl) this.audio.play({ url: t.previewUrl, title: t.title, artist: t.artist });
  }

  protected panDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('button, a')) return;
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
