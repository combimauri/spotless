import type { WrappedData } from '@spotless/wrapped-core';
import { demoWrapped } from '../../core/demo-data';
import { interpolate } from '../../core/i18n/i18n';
import { es } from '../../core/i18n/es';
import { buildSlides } from './slides';

const t = (key: string, params?: Record<string, string | number | undefined>) => {
  const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], es);
  return typeof value === 'string' ? interpolate(value, params ?? {}) : key;
};

describe('buildSlides', () => {
  it('builds the full story for measured data and ends on the summary', () => {
    const slides = buildSlides(demoWrapped(2026), t);
    const kinds = slides.map((s) => s.kind);
    expect(kinds[0]).toBe('intro-logo');
    expect(kinds[kinds.length - 1]).toBe('summary');
    expect(kinds).toEqual(expect.arrayContaining(['first-track', 'minutes', 'age-quiz', 'genres', 'song-countdown', 'crate', 'pack', 'artist-binder', 'twin', 'time-machine']));
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length);
  });

  it('paces the story: transition slides move on alone, interactive ones advance themselves', () => {
    const slides = buildSlides(demoWrapped(2026), t);
    const byKind = (k: string) => slides.filter((s) => s.kind === k);
    expect(byKind('text').length).toBeGreaterThan(0);
    for (const s of byKind('text')) expect(s.autoMs).toBeGreaterThanOrEqual(3200);
    for (const k of ['song-countdown', 'age-quiz', 'crate', 'pack', 'summary']) {
      for (const s of byKind(k)) expect(s.selfAdvance).toBe(true);
    }
    expect(byKind('minutes')[0].autoMs).toBeUndefined();
    expect(byKind('minutes')[0].introMs).toBeGreaterThan(1500);
    expect(slides.findIndex((s) => s.kind === 'song-countdown')).toBeLessThan(slides.findIndex((s) => s.id === 'songs'));
  });

  it('adapts the copy for playlist (ranked) wraps', () => {
    const base = demoWrapped(2026);
    const ranked: WrappedData = {
      ...base,
      dataKind: 'ranked',
      playlistTitle: '2026 Recap',
      firstTrack: undefined,
      timeMachine: [],
      audioTwin: undefined,
      totals: { ...base.totals, tracks: 99 },
    };
    const slides = buildSlides(ranked, t);
    const kinds = slides.map((s) => s.kind);
    expect(kinds).not.toContain('first-track');
    expect(kinds).not.toContain('time-machine');
    expect(slides.find((s) => s.id === 'songs-teaser')?.title).toBe('Tu «2026 Recap» tiene 99 canciones.');
  });
});

describe('interpolate', () => {
  it('formats numbers with the locale and fills params', () => {
    expect(interpolate('{n} minutos', { n: 48312 }, 'es-ES')).toBe('48.312 minutos');
    expect(interpolate('Hola, {name}', { name: 'Ana' })).toBe('Hola, Ana');
  });
});
