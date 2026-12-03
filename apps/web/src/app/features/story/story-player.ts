import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { AudioPlayer } from '../../core/audio-player';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import { Logo } from '../../ui/logo';
import { ThermalBg } from '../../ui/thermal-bg';
import { ACCENT_VAR, DEFAULT_INTRO_MS, ListKind, buildSlides } from './slides';
import { SlideView } from './slide-view';
import { ReceiptsSheet } from './receipts-sheet';
import { captureElement } from '../share/capture';
import { ShareImage, ShareSheet } from '../share/share-sheet';

@Component({
  selector: 'sl-story-player',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ThermalBg, Logo, SlideView, ReceiptsSheet, ShareSheet, TranslatePipe],
  host: {
    '[style.--accent]': 'accentVar()',
    '(window:keydown)': 'onKey($event)',
  },
  template: `
    <div class="backdrop" aria-hidden="true"></div>
    <section
      #frame
      class="frame grain"
      role="region"
      aria-roledescription="story"
      [attr.aria-label]="'common.brand' | t"
      (pointerdown)="onPointerDown($event)"
      (pointerup)="onPointerUp($event)"
      (pointercancel)="held.set(false)"
      (pointerleave)="held.set(false)"
    >
      <sl-thermal-bg [palette]="slide().palette" [mode]="slide().mode" [seed]="index()" [capturable]="true" />

      <div class="stage" [class.back]="direction() < 0" aria-live="polite">
        @for (s of currentSlide(); track s.id) {
          <sl-slide-view
            class="slide"
            animate.enter="slide-enter"
            animate.leave="slide-leave"
            [slide]="s"
            [data]="data()"
            [shareUrl]="shareUrl()"
            [canDelete]="canDelete()"
            (next)="next()"
            (restart)="goTo(0)"
            (deleteWrap)="deleteWrap.emit()"
          />
        }
      </div>

      <header class="chrome-top" data-chrome>
        <div
          class="progress"
          role="progressbar"
          aria-valuemin="1"
          [attr.aria-valuemax]="slides().length"
          [attr.aria-valuenow]="index() + 1"
          [attr.aria-label]="'story.progress' | t: { n: index() + 1, total: slides().length }"
        >
          @for (s of slides(); track s.id; let i = $index) {
            <span class="seg" [class.seen]="i < index()" [class.current]="i === index()"><i></i></span>
          }
        </div>
        <div class="topbar">
        <button class="round-btn exit-btn" type="button" (click)="openExit()" [attr.aria-label]="'story.exit.label' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
        </button>
        <div class="center">
          @if (audio.current() && audio.playing()) {
            <div class="now-playing" animate.enter="fade-in">
              <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="np-title">{{ audio.current()!.title }}</span>
              <span class="np-dot">·</span>
              <span class="np-artist">{{ audio.current()!.artist }}</span>
            </div>
          } @else {
            <sl-logo [size]="26" style="--logo-color:#fff" />
          }
        </div>
        <button class="round-btn" type="button" (click)="audio.toggleMute()" [attr.aria-label]="(audio.muted() ? 'story.unmute' : 'story.mute') | t">
          @if (audio.muted()) {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6" stroke-linecap="round"/></svg>
          } @else {
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" stroke-linecap="round"/></svg>
          }
        </button>
        </div>
      </header>

      <footer class="bottombar" data-chrome>
        <!-- while the slide animates in (or counts down to the next one): a thin timer line -->
        @for (id of timerKey(); track id) {
          @if (!introDone()) {
            <div class="timer" [class.paused]="paused()" [style.--dur]="timerMs() + 'ms'" aria-hidden="true"><i></i></div>
          }
        }
        @if (introDone()) {
          @if (showNext()) {
            <button class="next-btn" type="button" (click)="next()" animate.enter="rise-in">
              <span class="next-label">{{ 'common.next' | t }}</span>
              <span class="next-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>
              </span>
            </button>
          }
          @if (slide().shareable) {
            <button class="pill share" type="button" (click)="shareStory()" [disabled]="sharing()" animate.enter="rise-in">
              {{ (sharing() ? 'story.sharing' : 'story.share') | t }}
            </button>
          }
          @if (slide().receipts && data().dataKind === 'measured') {
            <button class="receipt-badge" type="button" (click)="receipts.set(slide().receipts!)" animate.enter="pop-in">
              <span>{{ 'story.receipts' | t }}</span>
            </button>
          }
        }
      </footer>

      @if (receipts(); as kind) {
        <sl-receipts-sheet [kind]="kind" [data]="data()" (closed)="receipts.set(null)" />
      }

      @if (shareImage(); as img) {
        <sl-share-sheet [image]="img" (closed)="shareImage.set(null)" />
      }

      @if (exitOpen()) {
        <div class="dialog-backdrop" data-chrome tabindex="-1" (click)="onExitBackdrop($event)" (keyup.escape)="exitOpen.set(false)" animate.enter="fade-in">
          <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="exit-title" aria-describedby="exit-body" animate.enter="pop-in">
            <h2 id="exit-title" class="display">{{ 'story.exit.title' | t }}</h2>
            <p id="exit-body">{{ (canDelete() ? 'story.exit.bodyOwn' : 'story.exit.bodyOther') | t }}</p>
            <div class="dialog-actions">
              <button #exitCancel type="button" class="pill pill-ghost" (click)="exitOpen.set(false)">{{ 'story.exit.cancel' | t }}</button>
              <button type="button" class="pill exit-confirm" (click)="confirmExit()">{{ 'story.exit.confirm' | t }}</button>
            </div>
          </div>
        </div>
      }
    </section>
  `,
  styleUrl: './story-player.scss',
})
export class StoryPlayer {
  readonly data = input.required<WrappedData>();
  readonly shareUrl = input<string | undefined>();
  readonly canDelete = input(false);
  /** Start at a given slide index (deep links / visual QA). */
  readonly startAt = input(0);
  readonly deleteWrap = output<void>();
  /** User confirmed leaving the Wrapped (parent navigates to the creation screen). */
  readonly exit = output<void>();

  protected readonly audio = inject(AudioPlayer);
  private readonly i18n = inject(I18n);
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');

  protected readonly slides = computed(() => {
    this.i18n.lang(); // rebuild copy when language changes
    return buildSlides(this.data(), (k, p) => this.i18n.t(k, p));
  });
  protected readonly index = signal(0);
  protected readonly direction = signal(1);
  protected readonly slide = computed(() => this.slides()[Math.min(this.index(), this.slides().length - 1)]);
  protected readonly currentSlide = computed(() => [this.slide()]);
  protected readonly accentVar = computed(() => ACCENT_VAR[this.slide().accent]);
  protected readonly receipts = signal<ListKind | null>(null);
  protected readonly sharing = signal(false);
  /** Captured story waiting in the share preview. */
  protected readonly shareImage = signal<ShareImage | null>(null);
  protected readonly exitOpen = signal(false);
  private readonly exitCancel = viewChild<ElementRef<HTMLButtonElement>>('exitCancel');

  private downAt: { x: number; y: number; t: number } | null = null;

  /* ---- pacing: intro timer → Next button, or auto-advance on transition slides */
  /** False while the slide's intro runs; then the Next / Share buttons show up. */
  protected readonly introDone = signal(false);
  /** Finger / mouse held down on the story: pause the timer (like holding a story). */
  protected readonly held = signal(false);
  /** The page is out of view (other tab, app in the background, screen off). */
  private readonly hidden = signal(typeof document !== 'undefined' && document.visibilityState === 'hidden');
  protected readonly paused = computed(() => this.held() || this.hidden() || this.exitOpen() || !!this.receipts() || !!this.shareImage());
  protected readonly timerMs = computed(() => this.slide().autoMs ?? this.slide().introMs ?? DEFAULT_INTRO_MS);
  /** Restarts the timer line's CSS animation on every slide change. */
  protected readonly timerKey = computed(() => [this.index()]);
  protected readonly showNext = computed(() => !this.slide().selfAdvance && this.index() < this.slides().length - 1);
  private timer?: ReturnType<typeof setTimeout>;
  private remaining = 0;
  private startedAt = 0;

  constructor() {
    // music only while the Wrapped is on screen: pause when the page is hidden, resume when it's back
    const onVisibility = () => {
      const hidden = document.visibilityState === 'hidden';
      this.hidden.set(hidden);
      if (hidden) this.audio.suspend();
      else this.audio.resume();
    };
    const onPageHide = () => this.audio.suspend();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onVisibility);
      // leaving the Wrapped (browser back, another route): silence
      this.audio.stop();
    });
    // new slide → restart the intro timer
    effect(() => {
      this.index();
      const ms = this.timerMs();
      untracked(() => {
        this.stopTimer();
        this.introDone.set(false);
        this.remaining = ms;
        if (!this.paused()) this.runTimer();
      });
    });
    // hold / dialogs pause it
    effect(() => {
      const paused = this.paused();
      untracked(() => (paused ? this.stopTimer() : this.runTimer()));
    });
    effect(() => {
      const start = this.startAt();
      untracked(() => this.index.set(Math.max(0, Math.min(start, this.slides().length - 1))));
    });
    // focus the safe choice when the exit dialog opens
    effect(() => this.exitCancel()?.nativeElement.focus());
    // music follows the slide
    effect(() => {
      const s = this.slide();
      untracked(() => {
        if (s.kind === 'genres') return; // genres slide drives audio itself
        if (s.audio) this.audio.play(s.audio);
      });
    });
  }

  next() {
    this.audio.unlock();
    const s = this.slide();
    if (s.kind === 'intro-logo') this.audio.play(s.audio);
    if (this.index() < this.slides().length - 1) {
      this.direction.set(1);
      this.index.update((i) => i + 1);
      this.receipts.set(null);
    }
  }

  prev() {
    if (this.index() > 0) {
      this.direction.set(-1);
      this.index.update((i) => i - 1);
      this.receipts.set(null);
    }
  }

  goTo(i: number) {
    this.direction.set(i < this.index() ? -1 : 1);
    this.index.set(i);
  }

  protected openExit() {
    this.receipts.set(null);
    this.exitOpen.set(true);
  }

  protected confirmExit() {
    this.exitOpen.set(false);
    this.audio.stop();
    this.exit.emit();
  }

  protected onExitBackdrop(e: MouseEvent) {
    if (e.target === e.currentTarget) this.exitOpen.set(false);
  }

  protected onKey(e: KeyboardEvent) {
    this.audio.unlock();
    if (this.shareImage()) {
      if (e.key === 'Escape') this.shareImage.set(null);
      return;
    }
    if (this.exitOpen()) {
      if (e.key === 'Escape') this.exitOpen.set(false);
      return;
    }
    if (this.receipts()) {
      if (e.key === 'Escape') this.receipts.set(null);
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (['ArrowRight', 'ArrowDown', ' ', 'PageDown'].includes(e.key)) {
      e.preventDefault();
      this.next();
    } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
      e.preventDefault();
      this.prev();
    }
  }

  private runTimer() {
    if (this.timer || this.introDone()) return;
    this.startedAt = performance.now();
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.slide().autoMs) this.next();
      else this.introDone.set(true);
    }, Math.max(0, this.remaining));
  }

  private stopTimer() {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.remaining -= performance.now() - this.startedAt;
  }

  protected onPointerDown(e: PointerEvent) {
    this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (!(e.target as HTMLElement).closest('button, a, input, [data-chrome]')) this.held.set(true);
  }

  protected onPointerUp(e: PointerEvent) {
    this.held.set(false);
    // pointerup is a user gesture: unlock audio before any control's click handler plays a song
    this.audio.unlock();
    const start = this.downAt;
    this.downAt = null;
    if (!start || this.receipts() || this.exitOpen() || this.shareImage()) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, [data-chrome], [data-interactive]')) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    // vertical swipe
    if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx)) {
      if (dy < 0) this.next();
      else this.prev();
      return;
    }
    if (Math.abs(dx) > 12 || performance.now() - start.t > 600) return; // drag or long press
    const rect = this.frame().nativeElement.getBoundingClientRect();
    if (e.clientX - rect.left < rect.width * 0.28) this.prev();
    else this.next();
  }

  /** Capture the story as an image and show it in the share preview (share or download from there). */
  protected async shareStory() {
    this.sharing.set(true);
    try {
      const blob = await captureElement(this.frame().nativeElement, { hideChrome: true });
      this.shareImage.set({ blob, filename: `spotless-${this.data().year}-${this.slide().id}.png` });
    } catch (err) {
      console.error(err);
    } finally {
      this.sharing.set(false);
    }
  }
}
