import {
  ChangeDetectionStrategy,
  Component,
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
import { ACCENT_VAR, ListKind, buildSlides } from './slides';
import { SlideView } from './slide-view';
import { ReceiptsSheet } from './receipts-sheet';
import { captureElement, shareOrDownload } from '../share/capture';

@Component({
  selector: 'sl-story-player',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ThermalBg, Logo, SlideView, ReceiptsSheet, TranslatePipe],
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

      <header class="topbar" data-chrome>
        <button class="round-btn" type="button" (click)="prev()" [attr.aria-label]="'common.back' | t" [disabled]="index() === 0">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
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
      </header>

      <footer class="bottombar" data-chrome>
        <nav class="nav" [attr.aria-label]="'common.brand' | t">
          @if (index() > 0) {
            <div class="nav-item" animate.enter="fade-in">
              <span class="nav-label">{{ 'common.back' | t }}</span>
              <button class="round-btn nav-btn prev-btn" type="button" (click)="prev()" [attr.aria-label]="'common.back' | t">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M6 11l6-6 6 6"/></svg>
              </button>
            </div>
          }
          @if (index() < slides().length - 1) {
            <div class="nav-item">
              <span class="nav-label">{{ 'common.next' | t }}</span>
              <button class="round-btn nav-btn next-btn" type="button" (click)="next()" [attr.aria-label]="'common.next' | t">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M6 13l6 6 6-6"/></svg>
              </button>
            </div>
          }
        </nav>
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
      </footer>

      @if (receipts(); as kind) {
        <sl-receipts-sheet [kind]="kind" [data]="data()" (closed)="receipts.set(null)" />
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

  private downAt: { x: number; y: number; t: number } | null = null;

  constructor() {
    effect(() => {
      const start = this.startAt();
      untracked(() => this.index.set(Math.max(0, Math.min(start, this.slides().length - 1))));
    });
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

  protected onKey(e: KeyboardEvent) {
    this.audio.unlock();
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

  protected onPointerDown(e: PointerEvent) {
    this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
  }

  protected onPointerUp(e: PointerEvent) {
    // pointerup is a user gesture: unlock audio before any control's click handler plays a song
    this.audio.unlock();
    const start = this.downAt;
    this.downAt = null;
    if (!start || this.receipts()) return;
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

  protected async shareStory() {
    this.sharing.set(true);
    try {
      const blob = await captureElement(this.frame().nativeElement, { hideChrome: true });
      await shareOrDownload(blob, `spotless-${this.data().year}-${this.slide().id}.png`, this.shareUrl());
    } catch (err) {
      console.error(err);
    } finally {
      this.sharing.set(false);
    }
  }
}
