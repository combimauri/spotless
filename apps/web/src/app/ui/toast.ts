import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';

/** Short, non-blocking message at the top of the screen. */
@Injectable({ providedIn: 'root' })
export class Toasts {
  readonly message = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  show(message: string, ms = 4500) {
    clearTimeout(this.timer);
    this.message.set(message);
    this.timer = setTimeout(() => this.message.set(null), ms);
  }
}

@Component({
  selector: 'sl-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toasts.message(); as m) {
      <div class="toast" role="status" aria-live="polite" animate.enter="toast-in" animate.leave="toast-out">{{ m }}</div>
    }
  `,
  styles: `
    .toast {
      position: fixed;
      z-index: 120;
      left: 50%;
      top: calc(64px + var(--safe-top));
      transform: translateX(-50%);
      width: max-content;
      max-width: min(calc(100vw - 32px), 420px);
      padding: 12px 18px;
      border-radius: 14px;
      background: #fff;
      color: #111;
      font-size: 13.5px;
      font-weight: 600;
      line-height: 1.4;
      text-align: center;
      box-shadow: 0 16px 40px rgb(0 0 0 / 0.45);
      pointer-events: none;
    }
    .toast-in {
      animation: toast-in 0.35s var(--ease-out) both;
    }
    .toast-out {
      animation: toast-out 0.25s ease both;
    }
    @keyframes toast-in {
      from {
        opacity: 0;
        transform: translate(-50%, -12px);
      }
    }
    @keyframes toast-out {
      to {
        opacity: 0;
        transform: translate(-50%, -12px);
      }
    }
  `,
})
export class Toast {
  protected readonly toasts = inject(Toasts);
}
