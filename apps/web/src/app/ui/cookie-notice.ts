import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../core/i18n/i18n';

const KEY = 'spotless.cookieNotice';

function alreadySeen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * One-time informative notice. Spotless only sets an essential cookie (device id to
 * remember your Wrapped), so this informs rather than asks for consent.
 */
@Component({
  selector: 'sl-cookie-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink],
  template: `
    @if (visible()) {
      <aside class="notice" role="region" [attr.aria-label]="'cookies.label' | t" animate.leave="notice-leave">
        <p>
          {{ 'cookies.text' | t }}
          <a routerLink="/privacidad" (click)="dismiss()">{{ 'cookies.more' | t }}</a>
        </p>
        <button type="button" class="pill" (click)="dismiss()">{{ 'cookies.ok' | t }}</button>
      </aside>
    }
  `,
  styles: `
    .notice {
      position: fixed;
      z-index: 90;
      left: 50%;
      bottom: calc(14px + var(--safe-bottom));
      transform: translateX(-50%);
      width: min(calc(100vw - 24px), 520px);
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 14px 14px 14px 18px;
      border-radius: 18px;
      background: rgb(36 36 36 / 0.94);
      border: 1px solid rgb(255 255 255 / 0.12);
      box-shadow: 0 20px 60px rgb(0 0 0 / 0.55);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      animation: notice-in 0.45s var(--ease-out) both 0.6s;
    }
    p {
      margin: 0;
      flex: 1;
      font-size: 13px;
      line-height: 1.45;
      color: var(--ink-dim);
    }
    a {
      color: #fff;
      font-weight: 600;
      white-space: nowrap;
    }
    .pill {
      flex: none;
      height: 38px;
      padding: 0 16px;
      font-size: 13.5px;
    }
    .notice-leave {
      animation: notice-out 0.25s ease both;
    }
    @keyframes notice-in {
      from {
        opacity: 0;
        transform: translate(-50%, 24px);
      }
    }
    @keyframes notice-out {
      to {
        opacity: 0;
        transform: translate(-50%, 24px);
      }
    }
    @media (max-width: 420px) {
      .notice {
        flex-direction: column;
        align-items: stretch;
        gap: 10px;
      }
    }
  `,
})
export class CookieNotice {
  protected readonly visible = signal(!alreadySeen());

  protected dismiss() {
    this.visible.set(false);
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* storage unavailable: it will show again next time */
    }
  }
}
