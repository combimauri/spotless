import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { WrappedData } from '@spotless/wrapped-core';
import { Api } from '../../core/api';
import { I18n, TranslatePipe } from '../../core/i18n/i18n';
import { MyWraps } from '../../core/my-wraps';
import { Session } from '../../core/session';
import { ConfirmDialog } from '../../ui/confirm-dialog';
import { StoryPlayer } from '../story/story-player';

/** `/wrapped` shows the visitor's own Wrapped; `/w/:slug` shows any (own or shared). */
@Component({
  selector: 'sl-wrapped-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StoryPlayer, ConfirmDialog, TranslatePipe],
  template: `
    @if (data(); as d) {
      <sl-story-player
        [data]="d"
        [shareUrl]="shareUrl()"
        [canDelete]="own()"
        [startAt]="start()"
        (deleteWrap)="confirmDelete.set(true)"
        (exit)="leave()"
      />
    } @else if (missing()) {
      <div class="missing">
        <p class="display">{{ i18n.t('notFound') }}</p>
        <a class="pill" href="/">Spotless</a>
      </div>
    }
    @if (confirmDelete()) {
      <sl-confirm-dialog
        [title]="'home.mine.deleteTitle' | t"
        [body]="'home.mine.deleteBody' | t"
        [confirmLabel]="'home.mine.deleteConfirm' | t"
        [cancelLabel]="'common.cancel' | t"
        [danger]="true"
        [busy]="deleting()"
        (cancelled)="confirmDelete.set(false)"
        (confirmed)="remove()"
      />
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
  private readonly mine = inject(MyWraps);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18n);

  private readonly remote = signal<{ slug: string; data: WrappedData } | null>(null);
  protected readonly missing = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly deleting = signal(false);

  /** The slug being shown (route param, or this device's own Wrapped on /wrapped). */
  private readonly activeSlug = computed(() => this.slug() ?? this.session.current()?.slug ?? this.mine.current()?.slug);

  protected readonly data = computed(() => {
    const slug = this.activeSlug();
    const cached = this.session.current();
    if (cached && (!slug || cached.slug === slug)) return cached.data;
    const r = this.remote();
    return r && r.slug === slug ? r.data : null;
  });
  protected readonly own = computed(() => this.mine.owns(this.activeSlug()));
  protected readonly shareUrl = computed(() => {
    const slug = this.activeSlug();
    return slug ? this.api.shareUrl(slug) : undefined;
  });
  protected readonly start = computed(() => Number(this.slide() ?? 0) || 0);

  constructor() {
    effect(() => {
      const slug = this.activeSlug();
      const cached = this.session.current();
      if (slug && !(cached && cached.slug === slug) && this.remote()?.slug !== slug) {
        this.api
          .getWrap(slug)
          .then((r) => this.remote.set({ slug: r.slug, data: r.data }))
          .catch(() => this.missing.set(true));
      } else if (!slug && !cached && this.mine.loaded()) {
        // /wrapped without any Wrapped on this device
        this.router.navigate(['/start']);
      }
    });
  }

  /** Exit confirmed in the player: back to the creation screen. */
  protected leave() {
    this.router.navigate(['/start']);
  }

  protected async remove() {
    const slug = this.activeSlug();
    if (!slug) return;
    this.deleting.set(true);
    try {
      await this.mine.remove(slug);
      await this.router.navigate(['/']);
    } finally {
      this.deleting.set(false);
      this.confirmDelete.set(false);
    }
  }
}
