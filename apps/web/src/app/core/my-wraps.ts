import { Injectable, computed, inject, signal } from '@angular/core';
import { Api, DeviceWrap } from './api';
import { Session } from './session';

/**
 * The Wrapped created from this device (no login: the API identifies the device
 * with an anonymous httpOnly cookie). One per device and year.
 */
@Injectable({ providedIn: 'root' })
export class MyWraps {
  private readonly api = inject(Api);
  private readonly session = inject(Session);

  /** null = not loaded yet. */
  readonly list = signal<DeviceWrap[] | null>(null);
  readonly loaded = computed(() => this.list() !== null);
  /** The most recent Wrapped of this device. */
  readonly current = computed(() => this.list()?.[0] ?? null);

  private inflight?: Promise<void>;

  constructor() {
    this.refresh();
  }

  refresh(): Promise<void> {
    this.inflight ??= this.api
      .deviceWraps()
      .then((list) => {
        this.list.set(list);
        // the locally cached Wrapped was deleted/replaced elsewhere → forget it
        const cached = this.session.current()?.slug;
        if (cached && !list.some((w) => w.slug === cached)) this.session.clear();
      })
      .catch(() => {
        // offline / API down: keep whatever we had, but stop showing "loading"
        if (this.list() === null) this.list.set([]);
      })
      .finally(() => (this.inflight = undefined));
    return this.inflight;
  }

  owns(slug: string | undefined): boolean {
    return !!slug && (!!this.list()?.some((w) => w.slug === slug) || this.session.current()?.slug === slug);
  }

  async remove(slug: string): Promise<void> {
    const cached = this.session.current();
    await this.api.deleteWrap(slug, cached?.slug === slug ? cached.deleteToken : undefined);
    if (cached?.slug === slug) this.session.clear();
    this.list.update((l) => (l ?? []).filter((w) => w.slug !== slug));
  }
}
