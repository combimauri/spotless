import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChild, viewChildren } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { captureElement, download } from '../../share/capture';
import { ShareImage, ShareSheet } from '../../share/share-sheet';
import { CardVariant, ShareCard } from '../../share/share-card';

@Component({
  selector: 'sl-summary-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ShareCard, ShareSheet],
  template: `
    <div class="wrap">
      <h2 class="display title rise-in">{{ 'story.summary.title' | t: { year: data().year } }}</h2>
      <p class="hint fade-in">{{ 'story.summary.hint' | t }}</p>

      <div class="viewport" data-interactive>
        <div #carousel class="carousel" (scroll)="onScroll($event)">
          @for (v of variants; track v; let i = $index) {
            <!-- mouse shortcut; keyboard users get the arrow buttons below -->
            <div class="slot" [class.active]="i === active()" tabindex="-1" (click)="select(i)" (keydown.enter)="select(i)">
              <sl-share-card #card [data]="data()" [variant]="v" [paused]="busy()" />
            </div>
          }
        </div>
        <!-- desktop has no swipe: arrows (and clicking a side card) move the carousel -->
        <button type="button" class="round-btn nav prev" (click)="select(active() - 1)" [disabled]="active() === 0" [attr.aria-label]="'story.summary.prevCard' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
        </button>
        <button type="button" class="round-btn nav next" (click)="select(active() + 1)" [disabled]="active() === variants.length - 1" [attr.aria-label]="'story.summary.nextCard' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
        </button>
      </div>

      <div class="dots" aria-hidden="true">
        @for (v of variants; track v; let i = $index) {
          <i [class.on]="i === active()"></i>
        }
      </div>

      <div class="actions">
        <button type="button" class="pill" (click)="share()" [disabled]="busy()">{{ 'story.summary.share' | t }}</button>
        <button type="button" class="pill pill-ghost" (click)="save()" [disabled]="busy()">{{ 'story.summary.download' | t }}</button>
      </div>
      <div class="links">
        @if (shareUrl()) {
          <button type="button" class="link" (click)="copy()">{{ (copied() ? 'story.summary.copied' : 'story.summary.copyLink') | t }}</button>
        }
        <button type="button" class="link" (click)="restart.emit()">{{ 'story.summary.again' | t }}</button>
        @if (canDelete()) {
          <button type="button" class="link danger" (click)="deleteWrap.emit()">{{ 'story.summary.delete' | t }}</button>
        }
      </div>
    </div>
    @if (shareImage(); as img) {
      <sl-share-sheet [image]="img" (closed)="shareImage.set(null)" />
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
    }
    .wrap {
      position: absolute;
      inset: 9cqh 0 4cqh;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.4cqh;
    }
    .title {
      font-size: clamp(16px, 5.6cqw, 28px);
      text-align: center;
      padding: 0 8cqw;
    }
    .hint {
      margin: 0;
      font-size: 12px;
      color: var(--ink-dim);
    }
    .viewport {
      position: relative;
      width: 100%;
      flex: 1;
      min-height: 0;
    }
    .carousel {
      width: 100%;
      height: 100%;
      display: flex;
      gap: 5cqw;
      overflow-x: auto;
      scroll-snap-type: x mandatory;
      padding: 1cqh 22cqw;
      scrollbar-width: none;
      &::-webkit-scrollbar { display: none; }
    }
    .slot {
      flex: none;
      height: 100%;
      aspect-ratio: 9 / 16;
      scroll-snap-align: center;
      border-radius: 10px;
      overflow: hidden;
      box-shadow: 0 16px 40px rgb(0 0 0 / 0.5);
      transform: scale(0.92);
      opacity: 0.6;
      transition: transform 0.35s var(--ease-out), opacity 0.35s;
      cursor: pointer;
      &.active { transform: none; opacity: 1; cursor: default; }
      sl-share-card { height: 100%; width: auto; }
    }
    .nav {
      position: absolute;
      top: 50%;
      translate: 0 -50%;
      display: none;
      &.prev { left: 4cqw; }
      &.next { right: 4cqw; }
      &:disabled { opacity: 0; pointer-events: none; }
      svg { width: 18px; height: 18px; }
    }
    @media (hover: hover) and (pointer: fine) {
      .nav { display: grid; }
    }
    .dots {
      display: flex;
      gap: 6px;
      i { width: 6px; height: 6px; border-radius: 50%; background: rgb(255 255 255 / 0.25); }
      i.on { background: var(--accent); }
    }
    .actions {
      display: flex;
      gap: 10px;
      .pill { height: 40px; font-size: 14px; }
    }
    .links {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      justify-content: center;
    }
    .link {
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-dim);
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .danger { color: #ff8a80; }
  `,
})
export class SummarySlide {
  readonly data = input.required<WrappedData>();
  readonly shareUrl = input<string | undefined>();
  readonly canDelete = input(false);
  readonly restart = output<void>();
  readonly deleteWrap = output<void>();

  private readonly i18n = inject(I18n);
  private readonly cards = viewChildren('card', { read: ElementRef });
  private readonly carousel = viewChild.required<ElementRef<HTMLElement>>('carousel');
  protected readonly variants: CardVariant[] = ['year', 'moments', 'identity'];
  protected readonly active = signal(0);
  protected readonly busy = signal(false);
  protected readonly shareImage = signal<ShareImage | null>(null);
  protected readonly copied = signal(false);

  /** Distance between two snapped cards (card width + gap). */
  private step(el: HTMLElement): number {
    const slot = el.firstElementChild as HTMLElement | null;
    return slot ? slot.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0') : 0;
  }

  protected onScroll(e: Event) {
    const el = e.target as HTMLElement;
    const step = this.step(el);
    if (!step) return;
    this.active.set(Math.max(0, Math.min(this.variants.length - 1, Math.round(el.scrollLeft / step))));
  }

  protected select(i: number) {
    if (i < 0 || i >= this.variants.length || i === this.active()) return;
    const el = this.carousel().nativeElement;
    el.scrollTo({ left: i * this.step(el), behavior: 'smooth' });
  }

  private async render(): Promise<Blob> {
    const el = this.cards()[this.active()]?.nativeElement as HTMLElement;
    return captureElement(el, { width: 1080 });
  }

  private filename() {
    return `spotless-wrapped-${this.data().year}-${this.variants[this.active()]}.png`;
  }

  /** Render the card and show it in the share preview (share or download from there). */
  protected async share() {
    this.busy.set(true);
    try {
      this.shareImage.set({ blob: await this.render(), filename: this.filename() });
    } finally {
      this.busy.set(false);
    }
  }

  protected async save() {
    this.busy.set(true);
    try {
      download(await this.render(), this.filename());
    } finally {
      this.busy.set(false);
    }
  }

  protected async copy() {
    const url = this.shareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      prompt(this.i18n.t('story.summary.copyLink'), url);
    }
  }
}
