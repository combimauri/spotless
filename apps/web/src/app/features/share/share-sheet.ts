import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/i18n';
import { download } from './capture';

export interface ShareImage {
  blob: Blob;
  filename: string;
}

/**
 * Preview of a ready-to-share story image with two ways out: the system share sheet
 * (image only, so apps like Instagram receive the picture) or a download.
 * The share call happens on its own tap, which browsers require for navigator.share.
 */
@Component({
  selector: 'sl-share-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  host: { 'data-chrome': '' },
  template: `
    <div class="backdrop" tabindex="-1" (click)="onBackdrop($event)" (keyup.escape)="closed.emit()" animate.enter="fade-in">
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="share-title" animate.enter="pop-in">
        <button #close type="button" class="round-btn close" (click)="closed.emit()" [attr.aria-label]="'common.close' | t">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <h2 id="share-title" class="display">{{ 'story.shareSheet.title' | t }}</h2>
        <img class="preview" [src]="url()" [alt]="'story.shareSheet.title' | t" />
        <div class="actions">
          @if (canShare()) {
            <button type="button" class="pill" (click)="share()">{{ 'story.shareSheet.share' | t }}</button>
          }
          <button type="button" class="pill" [class.pill-ghost]="canShare()" (click)="save()">{{ 'story.shareSheet.download' | t }}</button>
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 40;
    }
    .backdrop {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      padding: 16px;
      background: rgb(0 0 0 / 0.7);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    .sheet {
      position: relative;
      width: min(100%, 340px);
      max-height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      padding: 18px 16px 16px;
      border-radius: 20px;
      background: #242424;
      border: 1px solid rgb(255 255 255 / 0.1);
      box-shadow: 0 30px 80px rgb(0 0 0 / 0.6);
    }
    .close {
      position: absolute;
      top: 10px;
      right: 10px;
      width: 32px;
      height: 32px;
      svg {
        width: 16px;
        height: 16px;
      }
    }
    h2 {
      margin: 0;
      padding: 0 36px;
      font-size: 18px;
      text-align: center;
      color: var(--accent);
    }
    .preview {
      display: block;
      height: min(58cqh, 520px);
      aspect-ratio: 9 / 16;
      max-width: 100%;
      object-fit: contain;
      border-radius: 12px;
      box-shadow: 0 16px 40px rgb(0 0 0 / 0.5);
      /* long-press on mobile saves the picture too */
      -webkit-touch-callout: default;
      user-select: auto;
    }
    .actions {
      display: flex;
      gap: 10px;
      width: 100%;
      .pill {
        flex: 1;
        height: 44px;
        padding: 0 12px;
        font-size: 14px;
      }
    }
  `,
})
export class ShareSheet {
  readonly image = input.required<ShareImage>();
  readonly closed = output<void>();
  private readonly closeBtn = viewChild<ElementRef<HTMLButtonElement>>('close');

  private readonly file = computed(() => new File([this.image().blob], this.image().filename, { type: 'image/png' }));
  protected readonly url = signal('');
  protected readonly canShare = computed(() => {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    return !!nav.share && !!nav.canShare?.({ files: [this.file()] });
  });

  constructor() {
    afterNextRender(() => {
      this.url.set(URL.createObjectURL(this.image().blob));
      this.closeBtn()?.nativeElement.focus();
    });
    inject(DestroyRef).onDestroy(() => {
      if (this.url()) URL.revokeObjectURL(this.url());
    });
  }

  /** Image only, no text or link: with text, Instagram drops out of the sheet or gets a link instead. */
  protected async share() {
    try {
      await navigator.share({ files: [this.file()] });
      this.closed.emit();
    } catch (err) {
      // cancelled: stay on the preview; anything else: fall back to a download
      if ((err as DOMException)?.name !== 'AbortError') this.save();
    }
  }

  protected save() {
    download(this.image().blob, this.image().filename);
    this.closed.emit();
  }

  protected onBackdrop(e: MouseEvent) {
    if (e.target === e.currentTarget) this.closed.emit();
  }
}
