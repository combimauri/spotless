import { Injectable, inject, signal } from '@angular/core';
import { Api, Me } from './api';

/** Optional Google login state. */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(Api);
  readonly me = signal<Me | null>(null);
  readonly checked = signal(false);

  constructor() {
    this.refresh();
  }

  async refresh() {
    try {
      this.me.set(await this.api.me());
    } catch {
      this.me.set(null);
    } finally {
      this.checked.set(true);
    }
  }

  login() {
    location.href = this.api.loginUrl();
  }

  async logout() {
    await this.api.logout().catch(() => undefined);
    this.me.set(null);
  }
}
