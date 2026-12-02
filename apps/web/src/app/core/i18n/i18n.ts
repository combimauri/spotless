import { DOCUMENT } from '@angular/common';
import { Injectable, Pipe, PipeTransform, computed, effect, inject, signal } from '@angular/core';
import { en } from './en';
import { es, type Dict } from './es';

export type Lang = 'es' | 'en';
const DICTS: Record<Lang, Dict> = { es, en };
const STORAGE_KEY = 'spotless.lang';

function detect(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    /* storage unavailable */
  }
  const nav = (globalThis.navigator?.languages ?? [globalThis.navigator?.language ?? 'es']).join(',').toLowerCase();
  const esIdx = nav.search(/\bes\b|es-/);
  const enIdx = nav.search(/\ben\b|en-/);
  if (enIdx >= 0 && (esIdx < 0 || enIdx < esIdx)) return 'en';
  return 'es';
}

/** Lightweight runtime i18n (signals), so the language can be switched without reloading. */
@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>(detect());
  readonly dict = computed(() => DICTS[this.lang()]);
  readonly locale = computed(() => this.dict().meta.locale);

  constructor() {
    const doc = inject(DOCUMENT);
    effect(() => {
      doc.documentElement.lang = this.lang();
      try {
        localStorage.setItem(STORAGE_KEY, this.lang());
      } catch {
        /* ignore */
      }
    });
  }

  toggle() {
    this.lang.update((l) => (l === 'es' ? 'en' : 'es'));
  }

  /** Look up a dotted key (`story.minutes.unit`) and interpolate `{params}`. */
  t(key: string, params?: Record<string, string | number | undefined>): string {
    const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], this.dict());
    if (typeof value !== 'string') return key;
    return params ? interpolate(value, params, this.locale()) : value;
  }

  /** Raw access to arrays/objects in the dictionary. */
  raw<T = unknown>(key: string): T {
    return key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], this.dict()) as T;
  }

  number(n: number): string {
    return new Intl.NumberFormat(this.locale()).format(n);
  }

  date(ms: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }): string {
    return new Intl.DateTimeFormat(this.locale(), opts).format(new Date(ms));
  }
}

export function interpolate(template: string, params: Record<string, string | number | undefined>, locale = 'es-ES'): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = params[k];
    if (v === undefined) return '';
    return typeof v === 'number' ? new Intl.NumberFormat(locale).format(v) : v;
  });
}

/** `{{ 'story.next' | t }}` / `{{ 'common.streams' | t: { n: 3 } }}` — impure so it follows language changes. */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18n);
  transform(key: string, params?: Record<string, string | number | undefined>): string {
    return this.i18n.t(key, params);
  }
}
