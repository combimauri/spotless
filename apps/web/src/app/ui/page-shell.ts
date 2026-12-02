import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../core/auth';
import { I18n, TranslatePipe } from '../core/i18n/i18n';
import { Logo } from './logo';
import { ThermalBg, ThermalMode, ThermalPalette } from './thermal-bg';

/** Layout for the non-story pages: thermal background, header, centered column. */
@Component({
  selector: 'sl-page-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Logo, ThermalBg, TranslatePipe],
  template: `
    <sl-thermal-bg class="bg" [palette]="palette()" [mode]="mode()" [quality]="0.3" />
    <div class="grain-layer grain" aria-hidden="true"></div>
    <header class="top">
      <a routerLink="/" class="brand" aria-label="Spotless">
        <sl-logo [size]="30" [wordmark]="true" />
      </a>
      <nav>
        <button type="button" class="lang" (click)="i18n.toggle()" [attr.aria-label]="'common.language' | t">
          {{ i18n.lang() === 'es' ? 'EN' : 'ES' }}
        </button>
        @if (auth.me(); as me) {
          <a routerLink="/me" class="avatar" [attr.aria-label]="'common.myWraps' | t">
            @if (me.avatarUrl) {
              <img [src]="me.avatarUrl" alt="" referrerpolicy="no-referrer" />
            } @else {
              {{ me.name.charAt(0) }}
            }
          </a>
        } @else if (showLogin()) {
          <button type="button" class="login" (click)="auth.login()">{{ 'common.login' | t }}</button>
        }
      </nav>
    </header>
    <main [class.wide]="wide()">
      <ng-content />
    </main>
    <footer class="foot">{{ 'home.privacy' | t }}</footer>
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      flex-direction: column;
      min-height: 100dvh;
      background: var(--bg);
      overflow-x: hidden;
    }
    .bg {
      position: fixed;
      inset: 0;
    }
    .grain-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
    }
    .top {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: calc(16px + var(--safe-top)) 20px 0;
      max-width: 1100px;
      width: 100%;
      margin: 0 auto;
    }
    .brand {
      text-decoration: none;
      color: var(--lime);
    }
    nav {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .lang,
    .login {
      height: 34px;
      padding: 0 14px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.1);
      backdrop-filter: blur(10px);
      font-size: 13px;
      font-weight: 700;
    }
    .avatar {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      overflow: hidden;
      display: grid;
      place-items: center;
      background: var(--lavender);
      color: #111;
      font-weight: 800;
      text-decoration: none;
      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
    }
    main {
      position: relative;
      z-index: 1;
      flex: 1;
      width: 100%;
      max-width: 560px;
      margin: 0 auto;
      padding: 28px 20px 40px;
    }
    main.wide {
      max-width: 1100px;
    }
    .foot {
      position: relative;
      z-index: 1;
      text-align: center;
      font-size: 12px;
      color: var(--ink-faint);
      padding: 0 20px calc(20px + var(--safe-bottom));
    }
    @media (max-width: 420px) {
      .login {
        font-size: 0;
        width: 34px;
        padding: 0;
        &::before {
          content: 'G';
          font-size: 14px;
        }
      }
    }
  `,
})
export class PageShell {
  readonly palette = input<ThermalPalette>('lime');
  readonly mode = input<ThermalMode>('edges');
  readonly wide = input(false);
  readonly showLogin = input(true);
  protected readonly i18n = inject(I18n);
  protected readonly auth = inject(Auth);
}
