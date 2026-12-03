import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import type { ArtistCard, WrappedData } from '@spotless/wrapped-core';
import { AudioPlayer } from '../../../core/audio-player';
import { TranslatePipe } from '../../../core/i18n/i18n';
import { FitText } from '../../../ui/fit-text';
import { Logo } from '../../../ui/logo';
import { ArtistCardView } from './artist-card';

/** Horizontal drag (px) that counts as a swipe rather than a tap. */
const SWIPE_PX = 50;
const TAP_PX = 8;
/** Share of the pack width you need to drag across to tear it open. */
const TEAR_OPEN = 0.45;
const REVEAL_MS = 900;

/**
 * Sealed holographic pack → swipe across to tear it open → five collectible artist
 * cards, #5 to #1. Tap a card to turn it over, swipe it away for the next one.
 * Your #1 arrives face down and has to be revealed.
 */
@Component({
  selector: 'sl-pack-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FitText, Logo, ArtistCardView],
  template: `
    <div class="wrap">
      @if (!opened()) {
        <button
          type="button"
          class="pack pop-in"
          [class.tearing]="tearing()"
          [class.dragging]="dragging()"
          [style.--tear]="tear()"
          (pointerdown)="packDown($event)"
          (pointermove)="packMove($event)"
          (pointerup)="packUp($event)"
          (pointercancel)="packCancel()"
          (keydown.enter)="open()"
          (keydown.space)="open()"
          [attr.aria-label]="'story.artists.packHintMouse' | t"
        >
          <span class="foil"></span>
          <span class="pack-top"></span>
          <span class="pack-title display" slFitText>{{ 'story.artists.packTitle' | t }}</span>
          <span class="pack-year">SPOTLESS · {{ data().year }}</span>
        </button>
        <p class="hint fade-in" style="animation-delay: 0.6s">
          <span class="touch">{{ 'story.artists.packHint' | t }} →</span>
          <span class="mouse">{{ 'story.artists.packHintMouse' | t }}</span>
        </p>
      } @else {
        @if (card(); as c) {
          <div class="stage">
            <button
              type="button"
              class="card-scene"
              [class.dragging]="dragging()"
              [style.--dx]="dx() + 'px'"
              (pointerdown)="cardDown($event)"
              (pointermove)="cardMove($event)"
              (pointerup)="cardUp($event)"
              (pointercancel)="cardCancel()"
              (keydown.enter)="tapCard()"
              (keydown.space)="tapCard()"
              (keydown.arrowright)="nextCard(); $event.stopPropagation()"
              [attr.aria-label]="hintKey() | t"
              [attr.data-k]="c.artistKey"
            >
              @for (k of [c.artistKey]; track k) {
                <span class="deal" animate.enter="deal-in">
                  @if (mystery()) {
                    <span class="mystery" [class.revealing]="revealing()">
                      <span class="foil"></span>
                      <span class="mystery-face">
                        <sl-logo [size]="64" style="--logo-color: #14122e; --logo-ink: var(--lime)" />
                        <span class="mystery-rank display">#1</span>
                      </span>
                      @if (revealing()) {
                        <span class="burst" aria-hidden="true">
                          @for (r of rays; track r) {
                            <i [style.--r]="r + 'deg'"></i>
                          }
                        </span>
                      }
                    </span>
                  } @else {
                    <sl-artist-card class="artist-card" [class.is-one]="c.rank === 1" [card]="c" [flipped]="flipped()" />
                  }
                </span>
              }
            </button>
            @if (!mystery()) {
              <button type="button" class="round-btn nav" data-chrome (click)="nextCard()" [attr.aria-label]="'story.artists.nextCard' | t">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
              </button>
            }
          </div>
          <div class="dots" aria-hidden="true">
            @for (x of order(); track x.artistKey; let i = $index) {
              <i [class.on]="i <= pos()"></i>
            }
          </div>
          <p class="hint" data-chrome>
            <span class="touch">{{ hintKey() | t }}</span>
            <span class="mouse">{{ hintKey() + 'Mouse' | t }}</span>
          </p>
        }
      }
    </div>
  `,
  styleUrl: './pack-slide.scss',
})
export class PackSlide {
  readonly data = input.required<WrappedData>();
  /** Swiped / tapped past the last card: move on to the next story. */
  readonly done = output<void>();
  private readonly audio = inject(AudioPlayer);

  protected readonly rays = Array.from({ length: 12 }, (_, i) => i * 30);
  protected readonly order = computed<ArtistCard[]>(() => [...this.data().artistCards].reverse());
  protected readonly opened = signal(false);
  protected readonly tearing = signal(false);
  protected readonly tear = signal(0);
  protected readonly pos = signal(0);
  protected readonly flipped = signal(false);
  protected readonly dx = signal(0);
  protected readonly dragging = signal(false);
  protected readonly revealed = signal(false);
  protected readonly revealing = signal(false);
  protected readonly card = computed(() => this.order()[this.pos()]);
  /** Your #1 comes face down until you reveal it (only worth it when there is a countdown before it). */
  protected readonly mystery = computed(() => this.card()?.rank === 1 && this.order().length > 1 && !this.revealed());
  protected readonly hintKey = computed(() => {
    if (this.mystery()) return 'story.artists.revealHint';
    return this.pos() < this.order().length - 1 ? 'story.artists.flipHint' : 'story.artists.lastHint';
  });

  private start: { x: number; y: number } | null = null;

  /* ------------------------------------------------------------- pack */

  protected packDown(e: PointerEvent) {
    if (this.tearing()) return;
    this.start = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  protected packMove(e: PointerEvent) {
    if (!this.start) return;
    const width = (e.currentTarget as HTMLElement).offsetWidth || 1;
    const moved = Math.abs(e.clientX - this.start.x);
    if (moved > TAP_PX) this.dragging.set(true);
    this.tear.set(Math.min(1, moved / width));
  }

  protected packUp(e: PointerEvent) {
    if (!this.start) return;
    const moved = Math.abs(e.clientX - this.start.x);
    this.start = null;
    this.dragging.set(false);
    // a full enough swipe tears it; a plain tap / click opens it too
    if (this.tear() >= TEAR_OPEN || moved <= TAP_PX) this.open();
    else this.tear.set(0);
  }

  protected packCancel() {
    this.start = null;
    this.dragging.set(false);
    this.tear.set(0);
  }

  protected open() {
    if (this.tearing()) return;
    this.tearing.set(true);
    this.tear.set(1);
    setTimeout(() => {
      this.opened.set(true);
      this.playCard();
    }, 650);
  }

  /* ------------------------------------------------------------ cards */

  protected cardDown(e: PointerEvent) {
    this.start = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  protected cardMove(e: PointerEvent) {
    if (!this.start || this.mystery()) return;
    const dx = e.clientX - this.start.x;
    if (Math.abs(dx) > TAP_PX) this.dragging.set(true);
    if (this.dragging()) this.dx.set(dx);
  }

  protected cardUp(e: PointerEvent) {
    if (!this.start) return;
    const dx = e.clientX - this.start.x;
    const dy = e.clientY - this.start.y;
    this.start = null;
    this.dragging.set(false);
    this.dx.set(0);
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) && !this.mystery()) this.nextCard();
    else if (Math.abs(dx) <= TAP_PX && Math.abs(dy) <= TAP_PX) this.tapCard();
  }

  protected cardCancel() {
    this.start = null;
    this.dragging.set(false);
    this.dx.set(0);
  }

  protected tapCard() {
    if (this.mystery()) this.reveal();
    else if (!this.revealing()) this.flipped.update((f) => !f);
  }

  protected nextCard() {
    if (this.mystery() || this.revealing()) return;
    if (this.pos() < this.order().length - 1) {
      this.flipped.set(false);
      this.pos.update((p) => p + 1);
      if (!this.mystery()) this.playCard();
    } else {
      this.done.emit();
    }
  }

  private reveal() {
    if (this.revealing()) return;
    this.revealing.set(true);
    setTimeout(() => {
      this.revealing.set(false);
      this.revealed.set(true);
      this.playCard();
    }, REVEAL_MS);
  }

  private playCard() {
    const c = this.card();
    if (c?.topTrack.previewUrl) this.audio.play({ url: c.topTrack.previewUrl, title: c.topTrack.title, artist: c.name });
  }
}
