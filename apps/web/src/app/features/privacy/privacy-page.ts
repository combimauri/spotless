import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import { PageShell } from '../../ui/page-shell';

interface Section {
  t: string;
  items: string[];
}

/** Plain-language privacy page: what Spotless stores, what it doesn't, and how to delete it. */
@Component({
  selector: 'sl-privacy-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageShell, TranslatePipe, RouterLink],
  template: `
    <sl-page-shell palette="violet">
      <h1 class="display title">{{ 'privacy.title' | t }}</h1>
      <p class="lead">{{ 'privacy.lead' | t }}</p>
      @for (s of sections(); track s.t) {
        <section>
          <h2 class="display">{{ s.t }}</h2>
          <ul>
            @for (item of s.items; track $index) {
              <li>{{ item }}</li>
            }
          </ul>
        </section>
      }
      <a routerLink="/" class="pill pill-ghost back">{{ 'privacy.back' | t }}</a>
    </sl-page-shell>
  `,
  styles: `
    .title { font-size: clamp(28px, 7vw, 40px); }
    .lead { color: var(--ink-dim); line-height: 1.55; margin: 12px 0 8px; }
    section { margin-top: 26px; }
    h2 { font-size: 18px; color: var(--lavender); margin-bottom: 10px; }
    ul { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 8px; }
    li { color: var(--ink-dim); line-height: 1.55; font-size: 14.5px; }
    .back { margin-top: 32px; text-decoration: none; }
  `,
})
export class PrivacyPage {
  private readonly i18n = inject(I18n);
  protected readonly sections = computed(() => this.i18n.raw<Section[]>('privacy.sections'));
}
