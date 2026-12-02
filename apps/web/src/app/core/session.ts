import { Injectable, signal } from '@angular/core';
import type { WrappedData } from '@spotless/wrapped-core';

interface Stored {
  data: WrappedData;
  slug?: string;
  deleteToken?: string;
}

const KEY = 'spotless.last';

/** The Wrapped the current visitor just generated (kept across reloads on this device). */
@Injectable({ providedIn: 'root' })
export class Session {
  readonly current = signal<Stored | null>(read());

  set(value: Stored) {
    this.current.set(value);
    try {
      localStorage.setItem(KEY, JSON.stringify(value));
    } catch {
      /* quota or private mode: keep in memory only */
    }
  }

  clear() {
    this.current.set(null);
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }
}

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored;
    return parsed?.data?.schemaVersion === 1 ? parsed : null;
  } catch {
    return null;
  }
}
