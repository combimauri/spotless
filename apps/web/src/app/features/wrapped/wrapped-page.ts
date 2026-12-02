import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { WrappedData } from '@spotless/wrapped-core';
import { Api } from '../../core/api';
import { I18n } from '../../core/i18n/i18n';
import { Session } from '../../core/session';
import { StoryPlayer } from '../story/story-player';

/** `/wrapped` shows the visitor's own Wrapped; `/w/:slug` shows a shared one. */
@Component({
  selector: 'sl-wrapped-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryPlayer],
  template: `
    @if (data(); as d) {
      <sl-story-player [data]="d" [shareUrl]="shareUrl()" [canDelete]="canDelete()" [startAt]="start()" (deleteWrap)="remove()" (exit)="leave()" />
    } @else if (missing()) {
      <div class="missing">
        <p class="display">{{ i18n.t('notFound') }}</p>
        <a class="pill" href="/">Spotless</a>
      </div>
    }
  `,
  styles: `
    .missing { min-height: 100dvh; display: grid; place-content: center; gap: 20px; text-align: center; padding: 20px; }
    .missing p { font-size: 24px; color: var(--coral); }
  `,
})
export class WrappedPage {
  /** Route param for shared links. */
  readonly slug = input<string>();
  /** Optional `?slide=N` deep link. */
  readonly slide = input<string>();

  private readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18n);

  private readonly remote = signal<WrappedData | null>(null);
  protected readonly missing = signal(false);

  protected readonly own = computed(() => {
    const s = this.session.current();
    const slug = this.slug();
    if (!s) return null;
    return !slug || s.slug === slug ? s : null;
  });
  protected readonly data = computed(() => (this.slug() && !this.own() ? this.remote() : this.own()?.data ?? null));
  protected readonly shareUrl = computed(() => {
    const slug = this.slug() ?? this.own()?.slug;
    return slug ? this.api.shareUrl(slug) : undefined;
  });
  protected readonly start = computed(() => Number(this.slide() ?? 0) || 0);
  protected readonly canDelete = computed(() => !!this.own()?.deleteToken);

  constructor() {
    effect(() => {
      const slug = this.slug();
      if (slug && !this.own()) {
        this.api
          .getWrap(slug)
          .then((r) => this.remote.set(r.data))
          .catch(() => this.missing.set(true));
      } else if (!slug && !this.session.current()) {
        this.router.navigate(['/start']);
      }
    });
  }

  /** Exit confirmed in the player: back to the creation screen. */
  protected leave() {
    this.router.navigate(['/start']);
  }

  protected async remove() {
    const own = this.own();
    if (!own?.slug) {
      this.session.clear();
      await this.router.navigate(['/']);
      return;
    }
    if (!confirm(this.i18n.t('story.summary.delete') + '?')) return;
    try {
      await this.api.deleteWrap(own.slug, own.deleteToken);
    } finally {
      this.session.clear();
      alert(this.i18n.t('story.summary.deleted'));
      await this.router.navigate(['/']);
    }
  }
}
