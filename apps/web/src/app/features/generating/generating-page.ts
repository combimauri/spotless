import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Generator, GenStep } from '../../core/generator';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import { PageShell } from '../../ui/page-shell';

const ORDER: GenStep[] = ['reading', 'counting', 'enriching', 'building', 'saving'];

@Component({
  selector: 'sl-generating-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShell, TranslatePipe, RouterLink],
  template: `
    <sl-page-shell palette="prism" mode="ripples" [showLogin]="false">
      @let s = gen.state();
      @if (s.step === 'error') {
        <div class="center">
          <h1 class="display title">{{ s.errorKey ? (s.errorKey | t: { year: gen.year }) : ('generating.error' | t) }}</h1>
          @if (s.years?.length) {
            <p class="lead">{{ 'generating.pickYear' | t }}</p>
            <div class="years">
              @for (y of s.years; track y) {
                <button type="button" class="pill" (click)="gen.retryYear(y)">{{ y }}</button>
              }
            </div>
          }
          @for (w of s.warnings ?? []; track $index) {
            <p class="warn">{{ w }}</p>
          }
          <a routerLink="/start" class="pill pill-ghost">{{ 'common.retry' | t }}</a>
        </div>
      } @else {
        <div class="center">
          <div class="orb" aria-hidden="true"></div>
          <h1 class="display title">{{ 'generating.title' | t }}</h1>
          <ol class="steps">
            @for (st of steps; track st; let i = $index) {
              <li [class.done]="i < current()" [class.active]="i === current()">
                <span class="dot"></span>
                {{ 'generating.steps.' + st | t }}
                @if (i === current() && s.detail) {
                  <small>{{ s.detail }}</small>
                }
              </li>
            }
          </ol>
          @if (s.progress !== undefined && current() <= 1) {
            <div class="bar"><span [style.width.%]="s.progress * 100"></span></div>
          }
          @if (s.playlist; as pl) {
            <p class="detected">✓ {{ 'playlist.matched' | t: { m: pl.matched, n: pl.total, title: pl.title } }}</p>
          }
          @for (d of s.detected ?? []; track d.fileName) {
            <p class="detected">✓ {{ 'upload.detected' | t: { n: d.plays, source: sourceName(d.source) } }}</p>
          }
        </div>
      }
    </sl-page-shell>
  `,
  styles: `
    .center { min-height: 60dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; text-align: center; }
    .title { font-size: clamp(24px, 6vw, 38px); text-wrap: balance; }
    .lead { color: var(--ink-dim); margin: 0; }
    .orb {
      width: 90px; height: 90px; border-radius: 50%;
      background: conic-gradient(from 0deg, var(--lime), var(--lavender), var(--coral), var(--aqua), var(--lime));
      filter: blur(2px); animation: spin 1.6s linear infinite;
      mask: radial-gradient(circle, transparent 52%, #000 54%);
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; text-align: left; }
    .steps li { display: flex; align-items: center; gap: 10px; color: var(--ink-faint); font-weight: 600; transition: color 0.3s; }
    .steps li.active { color: #fff; }
    .steps li.done { color: var(--lime); }
    .steps small { color: var(--ink-faint); font-weight: 500; margin-left: 6px; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: currentColor; }
    .active .dot { animation: pulse 1s ease-in-out infinite; }
    @keyframes pulse { 50% { transform: scale(1.6); opacity: 0.5; } }
    .bar { width: min(320px, 80vw); height: 6px; border-radius: 3px; background: rgb(255 255 255 / 0.12); overflow: hidden; }
    .bar span { display: block; height: 100%; background: var(--lime); transition: width 0.3s; }
    .detected { margin: 0; color: var(--ink-dim); font-size: 13px; }
    .years { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
    .warn { margin: 0; font-size: 12px; color: var(--ink-faint); max-width: 420px; }
  `,
})
export class GeneratingPage {
  protected readonly gen = inject(Generator);
  private readonly i18n = inject(I18n);
  protected readonly steps = ORDER;
  protected readonly current = computed(() => ORDER.indexOf(this.gen.state().step));

  protected sourceName(s: string) {
    return { 'apple-music': 'Apple Music', 'youtube-music': 'YouTube Music', deezer: 'Deezer', 'generic-csv': 'CSV', manual: '—' }[s] ?? s;
  }
}
