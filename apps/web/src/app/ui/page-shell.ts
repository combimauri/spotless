import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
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
      </nav>
    </header>
    <main [class.wide]="wide()">
      <ng-content />
    </main>
    <footer class="foot">
      {{ 'home.privacy' | t }} · <a routerLink="/privacidad">{{ 'privacy.title' | t }}</a>
    </footer>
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
    .lang {
      height: 34px;
      padding: 0 14px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.1);
      backdrop-filter: blur(10px);
      font-size: 13px;
      font-weight: 700;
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
    .foot a {
      color: var(--ink-dim);
    }
    .foot {
      position: relative;
      z-index: 1;
      text-align: center;
      font-size: 12px;
      color: var(--ink-faint);
      padding: 0 20px calc(20px + var(--safe-bottom));
    }
  `,
})
export class PageShell {
  readonly palette = input<ThermalPalette>('lime');
  readonly mode = input<ThermalMode>('edges');
  readonly wide = input(false);
  protected readonly i18n = inject(I18n);
}
