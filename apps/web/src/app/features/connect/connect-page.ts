import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MyWraps } from '../../core/my-wraps';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../core/i18n/i18n';
import { PageShell } from '../../ui/page-shell';

@Component({
  selector: 'sl-connect-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShell, RouterLink, TranslatePipe],
  template: `
    <sl-page-shell palette="lavender">
      <h1 class="display title rise-in">{{ 'connect.title' | t }}</h1>
      <p class="lead rise-in" style="animation-delay: .06s">{{ 'connect.lead' | t }}</p>
      @if (mine.current(); as w) {
        <p class="replace-note rise-in" role="note">{{ 'connect.replaceNotice' | t: { year: w.year } }}</p>
      }
      <div class="options">
        @for (o of options; track o.key; let i = $index) {
          <a class="option rise-in" [routerLink]="o.link" [style.--c]="o.color" [style.animation-delay]="0.12 + i * 0.07 + 's'">
            <span class="badge">{{ 'connect.' + o.key + '.badge' | t }}</span>
            <span class="t display">{{ 'connect.' + o.key + '.t' | t }}</span>
            <span class="d">{{ 'connect.' + o.key + '.d' | t }}</span>
            <span class="arrow" aria-hidden="true">→</span>
          </a>
        }
      </div>
    </sl-page-shell>
  `,
  styles: `
    .title {
      font-size: clamp(28px, 7vw, 44px);
    }
    .lead {
      color: var(--ink-dim);
      margin: 12px 0 28px;
      line-height: 1.5;
    }
    .replace-note {
      margin: -12px 0 22px;
      padding: 12px 16px;
      border-radius: 14px;
      background: color-mix(in srgb, var(--amber) 14%, transparent);
      border: 1px solid color-mix(in srgb, var(--amber) 45%, transparent);
      color: var(--amber);
      font-size: 13.5px;
      line-height: 1.45;
    }
    .options {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .option {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 22px 56px 22px 22px;
      border-radius: 20px;
      background: rgb(255 255 255 / 0.05);
      border: 1px solid rgb(255 255 255 / 0.1);
      backdrop-filter: blur(14px);
      text-decoration: none;
      transition:
        transform 0.25s var(--ease-out),
        border-color 0.25s,
        background 0.25s;
      &:hover {
        transform: translateY(-2px);
        border-color: var(--c);
        background: color-mix(in srgb, var(--c) 10%, transparent);
      }
    }
    .badge {
      align-self: flex-start;
      padding: 3px 10px;
      border-radius: 999px;
      background: var(--c);
      color: #111;
      font-size: 11px;
      font-weight: 800;
    }
    .t {
      font-size: 22px;
      color: var(--c);
    }
    .d {
      color: var(--ink-dim);
      line-height: 1.45;
      font-size: 14px;
    }
    .arrow {
      position: absolute;
      right: 22px;
      top: 50%;
      transform: translateY(-50%);
      font-size: 22px;
      color: var(--c);
    }
  `,
})
export class ConnectPage {
  protected readonly mine = inject(MyWraps);
  protected readonly options = [
    { key: 'playlist', link: '/start/playlist', color: 'var(--lime)' },
    { key: 'upload', link: '/start/upload', color: 'var(--coral)' },
    { key: 'manual', link: '/start/manual', color: 'var(--lavender)' },
  ];
}
