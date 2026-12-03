import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output, signal, viewChildren } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';
import { I18n, TranslatePipe } from '../../../core/i18n/i18n';
import { captureElement, copyLink, download, shareOrDownload } from '../../share/capture';
import { Toasts } from '../../../ui/toast';
import { CardVariant, ShareCard } from '../../share/share-card';

@Component({
  selector: 'sl-summary-slide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, ShareCard],
  template: `
    <div class="wrap">
      <h2 class="display title rise-in">{{ 'story.summary.title' | t: { year: data().year } }}</h2>
      <p class="hint fade-in">{{ 'story.summary.hint' | t }}</p>

      <div class="carousel" data-interactive (scroll)="onScroll($event)">
        @for (v of variants; track v; let i = $index) {
          <div class="slot" [class.active]="i === active()">
            <sl-share-card #card [data]="data()" [variant]="v" [paused]="busy()" />
          </div>
        }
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
    .carousel {
      width: 100%;
      flex: 1;
      min-height: 0;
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
      &.active { transform: none; opacity: 1; }
      sl-share-card { height: 100%; width: auto; }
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
  private readonly toasts = inject(Toasts);
  private readonly cards = viewChildren('card', { read: ElementRef });
  protected readonly variants: CardVariant[] = ['year', 'moments', 'identity'];
  protected readonly active = signal(0);
  protected readonly busy = signal(false);
  protected readonly copied = signal(false);

  protected onScroll(e: Event) {
    const el = e.target as HTMLElement;
    const slot = el.firstElementChild as HTMLElement | null;
    if (!slot) return;
    const step = slot.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0');
    this.active.set(Math.max(0, Math.min(this.variants.length - 1, Math.round(el.scrollLeft / step))));
  }

  private async render(): Promise<Blob> {
    const el = this.cards()[this.active()]?.nativeElement as HTMLElement;
    return captureElement(el, { width: 1080 });
  }

  private filename() {
    return `spotless-wrapped-${this.data().year}-${this.variants[this.active()]}.png`;
  }

  protected async share() {
    // copy first, while the tap still counts as a user gesture
    const copied = copyLink(this.shareUrl());
    this.busy.set(true);
    try {
      const blob = await this.render();
      if (await copied) this.toasts.show(this.i18n.t('story.linkCopied'));
      await shareOrDownload(blob, this.filename());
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
