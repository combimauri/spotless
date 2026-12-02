import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, MyWrap } from '../../core/api';
import { Auth } from '../../core/auth';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import { Artwork } from '../../ui/artwork';
import { PageShell } from '../../ui/page-shell';

@Component({
  selector: 'sl-me-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShell, TranslatePipe, RouterLink, Artwork],
  template: `
    <sl-page-shell palette="violet">
      <h1 class="display title">{{ 'me.title' | t }}</h1>
      @if (auth.me(); as me) {
        <p class="lead">{{ me.name }} · <button type="button" class="link" (click)="logout()">{{ 'common.logout' | t }}</button></p>
        @if (wraps().length) {
          <ul class="list">
            @for (w of wraps(); track w.slug) {
              <li>
                <a [routerLink]="['/w', w.slug]">
                  <sl-artwork class="art" [url]="w.topArtist?.imageUrl" [seed]="w.slug" [round]="true" />
                  <span class="meta">
                    <b class="display">{{ w.year }}</b>
                    <small>{{ w.topArtist?.name }} · {{ i18n.number(w.minutes) }} {{ 'common.minutes' | t }}</small>
                  </span>
                  <span aria-hidden="true">→</span>
                </a>
              </li>
            }
          </ul>
        } @else if (loaded()) {
          <p class="lead">{{ 'me.empty' | t }}</p>
        }
        <a routerLink="/start" class="pill pill-accent">{{ 'home.cta' | t: { year: year } }}</a>
      } @else if (auth.checked()) {
        <p class="lead">{{ 'me.loginLead' | t }}</p>
        <button type="button" class="pill" (click)="auth.login()">{{ 'common.login' | t }}</button>
      }
    </sl-page-shell>
  `,
  styles: `
    .title { font-size: clamp(28px, 7vw, 44px); margin-bottom: 8px; }
    .lead { color: var(--ink-dim); line-height: 1.5; margin: 0 0 24px; }
    .link { text-decoration: underline; color: var(--ink-dim); }
    .list { list-style: none; margin: 0 0 24px; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .list a {
      display: flex; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 16px; text-decoration: none;
      background: rgb(255 255 255 / 0.06); border: 1px solid rgb(255 255 255 / 0.08);
    }
    .art { width: 48px; }
    .meta { flex: 1; display: flex; flex-direction: column; }
    .meta b { font-size: 22px; color: var(--lavender); }
    .meta small { color: var(--ink-dim); }
  `,
})
export class MePage {
  protected readonly auth = inject(Auth);
  protected readonly i18n = inject(I18n);
  private readonly api = inject(Api);
  protected readonly year = new Date().getFullYear();
  protected readonly wraps = signal<MyWrap[]>([]);
  protected readonly loaded = signal(false);

  constructor() {
    effect(() => {
      if (this.auth.me()) {
        this.api
          .myWraps()
          .then((w) => this.wraps.set(w))
          .catch(() => this.wraps.set([]))
          .finally(() => this.loaded.set(true));
      }
    });
  }

  protected async logout() {
    await this.auth.logout();
  }
}
