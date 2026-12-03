import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import { MyWraps } from '../../core/my-wraps';
import { Artwork } from '../../ui/artwork';
import { ConfirmDialog } from '../../ui/confirm-dialog';
import { PageShell } from '../../ui/page-shell';
import { ShareCard } from '../share/share-card';
import { demoWrapped } from '../../core/demo-data';

@Component({
  selector: 'sl-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShell, RouterLink, TranslatePipe, ShareCard, Artwork, ConfirmDialog],
  template: `
    <sl-page-shell [wide]="true">
      <section class="hero">
        <div class="copy">
          <p class="eyebrow rise-in">{{ 'home.eyebrow' | t }}</p>
          <h1 class="display title rise-in" style="animation-delay: .08s">
            @for (line of titleLines(); track $index) {
              <span>{{ line }}</span>
            }
          </h1>
          <p class="lead rise-in" style="animation-delay: .16s">{{ 'home.lead' | t }}</p>
          @if (mine.current(); as w) {
            <!-- this device already has a Wrapped -->
            <div class="mine rise-in" style="animation-delay: .24s">
              <sl-artwork class="mine-art" [url]="w.topArtist?.imageUrl" [seed]="w.slug" [round]="true" />
              <div class="mine-meta">
                <p class="mine-title display">{{ 'home.mine.title' | t: { year: w.year } }}</p>
                <p class="mine-sub">{{ mineSub() }}</p>
              </div>
            </div>
            <div class="ctas rise-in" style="animation-delay: .3s">
              <a [routerLink]="['/w', w.slug]" class="pill pill-accent big">{{ 'home.mine.view' | t }}</a>
              <button type="button" class="pill pill-ghost big" (click)="dialog.set('replace')">{{ 'home.mine.create' | t }}</button>
            </div>
            <div class="mine-links rise-in" style="animation-delay: .36s">
              <a routerLink="/demo" class="demo-link">{{ 'home.demo' | t }}</a>
              <span aria-hidden="true">·</span>
              <button type="button" class="delete-link" (click)="dialog.set('delete')">{{ 'home.mine.delete' | t }}</button>
            </div>
          } @else {
            <div class="ctas rise-in" style="animation-delay: .24s">
              <a routerLink="/start" class="pill pill-accent big">{{ 'home.cta' | t: { year: year } }}</a>
              <a routerLink="/demo" class="pill pill-ghost big">{{ 'home.demo' | t }}</a>
            </div>
          }
        </div>
        <div class="cards" aria-hidden="true">
          <sl-share-card class="card c1" [data]="demo" variant="moments" />
          <sl-share-card class="card c2" [data]="demo" variant="year" />
          <sl-share-card class="card c3" [data]="demo" variant="identity" />
        </div>
      </section>

      <section class="how">
        <h2 class="display">{{ 'home.how' | t }}</h2>
        <ol>
          @for (s of steps(); track $index) {
            <li>
              <span class="num n">{{ $index + 1 }}</span>
              <h3>{{ s.t }}</h3>
              <p>{{ s.d }}</p>
            </li>
          }
        </ol>
      </section>
    </sl-page-shell>

    @if (dialog() === 'replace') {
      <sl-confirm-dialog
        [title]="'home.mine.replaceTitle' | t"
        [body]="'home.mine.replaceBody' | t"
        [confirmLabel]="'home.mine.replaceConfirm' | t"
        [cancelLabel]="'common.cancel' | t"
        (cancelled)="dialog.set(null)"
        (confirmed)="createNew()"
      />
    }
    @if (dialog() === 'delete') {
      <sl-confirm-dialog
        [title]="'home.mine.deleteTitle' | t"
        [body]="'home.mine.deleteBody' | t"
        [confirmLabel]="'home.mine.deleteConfirm' | t"
        [cancelLabel]="'common.cancel' | t"
        [danger]="true"
        [busy]="deleting()"
        (cancelled)="dialog.set(null)"
        (confirmed)="deleteMine()"
      />
    }
  `,
  styles: `
    .hero {
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      gap: 40px;
      align-items: center;
      min-height: min(72dvh, 640px);
    }
    .eyebrow {
      margin: 0 0 14px;
      color: var(--lime);
      font-weight: 700;
      font-size: 14px;
    }
    .title {
      font-size: clamp(34px, 6.4vw, 72px);
      color: #fff;
      span {
        display: block;
      }
      span:last-child {
        color: var(--lime);
      }
    }
    .lead {
      margin: 22px 0 30px;
      max-width: 520px;
      font-size: clamp(15px, 1.6vw, 18px);
      line-height: 1.5;
      color: var(--ink-dim);
    }
    .ctas {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .big {
      height: 52px;
      padding: 0 26px;
      font-size: 16px;
      text-decoration: none;
    }
    .mine {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 18px;
      padding: 12px 18px 12px 12px;
      border-radius: 18px;
      background: rgb(255 255 255 / 0.06);
      border: 1px solid rgb(255 255 255 / 0.1);
      backdrop-filter: blur(12px);
      max-width: 460px;
    }
    .mine-art {
      width: 56px;
      flex: none;
    }
    .mine-meta {
      min-width: 0;
    }
    .mine-title {
      margin: 0;
      font-size: 20px;
      color: var(--lime);
    }
    .mine-sub {
      margin: 4px 0 0;
      color: var(--ink-dim);
      font-size: 13px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .mine-links {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin-top: 16px;
      color: var(--ink-faint);
      font-size: 13px;
    }
    .demo-link {
      color: var(--ink-dim);
      font-weight: 600;
      text-underline-offset: 3px;
    }
    .delete-link {
      display: inline-block;
      color: #ff8a80;
      font-size: 13px;
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .cards {
      position: relative;
      height: 520px;
    }
    .card {
      position: absolute;
      width: 220px;
      border-radius: 12px;
      box-shadow: 0 30px 80px rgb(0 0 0 / 0.55);
      animation: rise-in 0.9s var(--ease-out) both;
    }
    .c1 { left: 0; top: 50px; transform: rotate(-8deg); animation-delay: 0.2s; }
    .c2 { left: 26%; top: 0; z-index: 2; animation-delay: 0.3s; }
    .c3 { right: 0; top: 70px; transform: rotate(8deg); animation-delay: 0.4s; }

    .how {
      margin-top: 60px;
      h2 {
        font-size: clamp(22px, 3vw, 34px);
        margin-bottom: 24px;
      }
      ol {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 16px;
      }
      li {
        padding: 22px;
        border-radius: 18px;
        background: rgb(255 255 255 / 0.05);
        border: 1px solid rgb(255 255 255 / 0.08);
        backdrop-filter: blur(12px);
      }
      .n {
        font-size: 34px;
        color: var(--lavender);
      }
      h3 {
        margin: 12px 0 6px;
        font-size: 17px;
      }
      p {
        margin: 0;
        color: var(--ink-dim);
        line-height: 1.5;
        font-size: 14px;
      }
    }

    @media (max-width: 860px) {
      .hero {
        grid-template-columns: 1fr;
        min-height: 0;
        padding-top: 20px;
      }
      .cards {
        height: 360px;
        max-width: 420px;
        width: 100%;
        margin: 0 auto;
      }
      .card { width: 160px; }
      .c2 { left: calc(50% - 80px); }
      .how ol { grid-template-columns: 1fr; }
    }
  `,
})
export class HomePage {
  private readonly i18n = inject(I18n);
  protected readonly mine = inject(MyWraps);
  private readonly router = inject(Router);
  protected readonly dialog = signal<'replace' | 'delete' | null>(null);
  protected readonly deleting = signal(false);

  protected readonly mineSub = computed(() => {
    const w = this.mine.current();
    if (!w) return '';
    const parts = [w.topArtist?.name, w.playlistTitle].filter(Boolean);
    return parts.join(' · ');
  });

  protected createNew() {
    this.dialog.set(null);
    this.router.navigate(['/start']);
  }

  protected async deleteMine() {
    const w = this.mine.current();
    if (!w) return;
    this.deleting.set(true);
    try {
      await this.mine.remove(w.slug);
    } finally {
      this.deleting.set(false);
      this.dialog.set(null);
    }
  }
  protected readonly year = new Date().getFullYear();
  protected readonly demo = demoWrapped();
  protected readonly titleLines = computed(() => this.i18n.t('home.title').split('\n'));
  protected readonly steps = computed(() => this.i18n.raw<{ t: string; d: string }[]>('home.steps'));
}
