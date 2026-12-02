import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, input, output, viewChild } from '@angular/core';

/** Modal confirmation (alertdialog). Escape or tapping outside cancels. */
@Component({
  selector: 'sl-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'backdrop',
    tabindex: '-1',
    '(click)': 'onBackdrop($event)',
    '(keydown.escape)': 'cancelled.emit()',
  },
  template: `
    <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="cd-title" aria-describedby="cd-body">
      <h2 id="cd-title" class="display">{{ title() }}</h2>
      <p id="cd-body">{{ body() }}</p>
      <div class="actions">
        <button #cancel type="button" class="pill pill-ghost" (click)="cancelled.emit()">{{ cancelLabel() }}</button>
        <button type="button" class="pill confirm" [class.danger]="danger()" [disabled]="busy()" (click)="confirmed.emit()">
          {{ confirmLabel() }}
        </button>
      </div>
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: grid;
      place-items: center;
      padding: 24px;
      background: rgb(0 0 0 / 0.62);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      animation: fade-in 0.25s ease both;
    }
    .dialog {
      width: min(100%, 360px);
      padding: 24px 20px 20px;
      border-radius: 20px;
      background: #242424;
      border: 1px solid rgb(255 255 255 / 0.1);
      box-shadow: 0 30px 80px rgb(0 0 0 / 0.6);
      text-align: center;
      animation: pop-in 0.35s var(--ease-spring) both;
    }
    h2 {
      font-size: 22px;
      color: var(--accent, var(--lime));
      text-wrap: balance;
    }
    p {
      margin: 12px 0 22px;
      color: var(--ink-dim);
      font-size: 14px;
      line-height: 1.45;
      text-wrap: balance;
    }
    .actions {
      display: flex;
      gap: 10px;
    }
    .pill {
      flex: 1;
      height: 44px;
      padding: 0 12px;
      font-size: 14px;
    }
    .danger {
      background: #ff8a80;
      color: #2a0d0b;
    }
  `,
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly body = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly cancelLabel = input.required<string>();
  readonly danger = input(false);
  readonly busy = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  private readonly cancel = viewChild.required<ElementRef<HTMLButtonElement>>('cancel');

  constructor() {
    // focus the safe choice
    afterNextRender(() => this.cancel().nativeElement.focus());
  }

  protected onBackdrop(e: MouseEvent) {
    if (e.target === e.currentTarget) this.cancelled.emit();
  }
}
