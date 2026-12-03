import type { WrappedData } from '@spotless/wrapped-core';
import type { ThermalMode, ThermalPalette } from '../../ui/thermal-bg';
import type { NowPlaying } from '../../core/audio-player';
import { minutesCountMs } from './slides/minutes-count';

export type SlideKind =
  | 'intro-logo'
  | 'intro-hello'
  | 'intro-count'
  | 'text'
  | 'first-track'
  | 'minutes'
  | 'age-quiz'
  | 'age-reveal'
  | 'status'
  | 'genres'
  | 'song-countdown'
  | 'list'
  | 'crate'
  | 'place'
  | 'pack'
  | 'artist-top'
  | 'artist-binder'
  | 'twin'
  | 'time-machine'
  | 'summary';

export type Accent = 'lime' | 'lavender' | 'coral' | 'aqua' | 'teal' | 'amber' | 'white';
export type ListKind = 'tracks' | 'artists' | 'albums' | 'genres';

export interface Slide {
  id: string;
  kind: SlideKind;
  accent: Accent;
  palette: ThermalPalette;
  mode: ThermalMode;
  /** Text for 'text' slides (already translated). */
  title?: string;
  sub?: string;
  /** Which list to show for 'list' slides. */
  list?: ListKind;
  /** Show the "Share this story" pill. */
  shareable?: boolean;
  /** Show the TOP 20 receipts badge. */
  receipts?: ListKind;
  /** Background music for this slide. */
  audio?: NowPlaying;
  /** Slide handles its own taps (quiz, pack, crate) — disable tap-to-advance inside it. */
  interactive?: boolean;
  /** Slide decides when to move on (emits `next` itself): no "Next" button. */
  selfAdvance?: boolean;
  /** Transition slides: go to the next one on their own after this many ms. */
  autoMs?: number;
  /** Content slides: ms of intro animation before the Next / Share buttons show up. */
  introMs?: number;
}

/** Default intro before the bottom buttons appear. */
export const DEFAULT_INTRO_MS = 1500;

/** Reading time for a transition slide: long enough to read it twice, never a wait. */
export function readingMs(...texts: (string | undefined)[]): number {
  const chars = texts.reduce((n, x) => n + (x?.length ?? 0), 0);
  return Math.round(Math.min(6500, Math.max(3200, 2200 + chars * 45)));
}

export const ACCENT_VAR: Record<Accent, string> = {
  lime: 'var(--lime)',
  lavender: 'var(--lavender)',
  coral: 'var(--coral)',
  aqua: 'var(--aqua)',
  teal: 'var(--teal)',
  amber: 'var(--amber)',
  white: '#fff',
};

export const TIER_STYLE: { accent: Accent; palette: ThermalPalette }[] = [
  { accent: 'aqua', palette: 'lime' },
  { accent: 'coral', palette: 'lime' },
  { accent: 'teal', palette: 'lime' },
  { accent: 'lavender', palette: 'lime' },
  { accent: 'amber', palette: 'lime' },
  { accent: 'lime', palette: 'lime' },
];

/** Per-kind pacing: which slides move on alone, and how long each intro animation runs. */
const TIMING: Partial<Record<SlideKind, Pick<Slide, 'autoMs' | 'introMs' | 'selfAdvance'>>> = {
  'intro-hello': { autoMs: 2600 },
  'intro-count': { introMs: 2600 },
  'age-quiz': { selfAdvance: true },
  'age-reveal': { introMs: 2600 },
  crate: { selfAdvance: true },
  pack: { selfAdvance: true },
};

type T = (key: string, params?: Record<string, string | number | undefined>) => string;

const song = (t?: { previewUrl?: string; title: string; artist: string }): NowPlaying | undefined =>
  t?.previewUrl ? { url: t.previewUrl, title: t.title, artist: t.artist } : undefined;

/** Turn a WrappedData into the ordered list of story slides. */
export function buildSlides(d: WrappedData, t: T): Slide[] {
  const s: Slide[] = [];
  const topSong = d.topTracks[0];
  const bgSong = song(topSong);
  const n = (v: number) => v;

  s.push({ id: 'logo', kind: 'intro-logo', accent: 'lavender', palette: 'lavender', mode: 'ripples', audio: bgSong });
  s.push({ id: 'hello', kind: 'intro-hello', accent: 'lavender', palette: 'lavender', mode: 'ripples', audio: bgSong });
  if (d.usersCount && d.usersCount > 1) {
    s.push({ id: 'count', kind: 'intro-count', accent: 'lavender', palette: 'lavender', mode: 'ripples', audio: bgSong });
  }

  // First song of the year
  if (d.firstTrack) {
    const a = song(d.firstTrack);
    s.push({ id: 'first-teaser', kind: 'text', accent: 'amber', palette: 'amber', mode: 'edges', title: t('story.first.teaser'), audio: a ?? bgSong });
    s.push({ id: 'first', kind: 'first-track', accent: 'amber', palette: 'amber', mode: 'edges', shareable: true, audio: a ?? bgSong });
  }

  // Minutes
  const tier = TIER_STYLE[d.minutesTier];
  s.push({ id: 'minutes-teaser', kind: 'text', accent: 'lime', palette: 'lime', mode: 'edges', title: t('story.minutes.teaser'), sub: t('story.minutes.teaserSub'), audio: bgSong });
  s.push({ id: 'minutes', kind: 'minutes', accent: tier.accent, palette: tier.palette, mode: 'edges', shareable: true, introMs: minutesCountMs(d.minutesListened) + 600, audio: bgSong });

  // Listening age
  if (d.listeningAge) {
    const aud = song(d.topTracks[2] ?? topSong);
    s.push({ id: 'age-teaser', kind: 'text', accent: 'lavender', palette: 'lavender', mode: 'ripples', title: t('story.age.teaser'), sub: t('story.age.teaserSub'), audio: aud });
    if (d.listeningAge.previousAge) {
      s.push({ id: 'age-quiz', kind: 'age-quiz', accent: 'lavender', palette: 'lavender', mode: 'ripples', interactive: true, audio: aud });
    }
    s.push({ id: 'age', kind: 'age-reveal', accent: 'lavender', palette: 'lavender', mode: 'ripples', shareable: true, audio: aud });
  }

  // Relationship status
  {
    const aud = song(d.topTracks[1] ?? topSong);
    s.push({ id: 'status-teaser', kind: 'text', accent: 'lavender', palette: 'violet', mode: 'edges', title: t('story.status.teaser'), sub: t('story.status.teaserSub'), audio: aud });
    s.push({ id: 'status', kind: 'status', accent: 'lavender', palette: 'violet', mode: 'top', shareable: true, audio: aud });
  }

  // Genres
  if (d.topGenres.length >= 3) {
    s.push({ id: 'genres-teaser', kind: 'text', accent: 'coral', palette: 'coral', mode: 'swirl', title: t('story.genres.teaser', { n: n(d.totals.genres) }), sub: t('story.genres.teaserSub'), audio: bgSong });
    s.push({ id: 'genres', kind: 'genres', accent: 'coral', palette: 'coral', mode: 'swirl', shareable: true, interactive: true, receipts: 'genres' });
  }

  // Songs
  if (topSong) {
    s.push({
      id: 'songs-teaser',
      kind: 'text',
      accent: 'coral',
      palette: 'coral',
      mode: 'edges',
      title:
        d.dataKind === 'measured'
          ? t('story.songs.teaser', { n: d.totals.tracks })
          : d.dataKind === 'ranked' && d.playlistTitle
            ? t('story.songs.teaserRanked', { playlist: d.playlistTitle, n: d.totals.tracks })
            : t('story.songs.teaserSub'),
      sub: d.dataKind !== 'declared' ? t('story.songs.teaserCountdown') : undefined,
      audio: bgSong,
    });
    s.push({ id: 'song-countdown', kind: 'song-countdown', accent: 'coral', palette: 'coral', mode: 'edges', interactive: true, selfAdvance: true });
    s.push({ id: 'songs', kind: 'list', list: 'tracks', accent: 'coral', palette: 'coral', mode: 'top', shareable: true, receipts: 'tracks', audio: bgSong });
  }

  // Albums
  if (d.topAlbums.length >= 3) {
    const aud = song(d.topTracks[3] ?? topSong);
    s.push({ id: 'albums-teaser', kind: 'text', accent: 'aqua', palette: 'aqua', mode: 'edges', title: t('story.albums.teaser', { n: d.totals.albums }), sub: t('story.albums.teaserSub'), audio: aud });
    s.push({ id: 'crate', kind: 'crate', accent: 'aqua', palette: 'aqua', mode: 'top', interactive: true, audio: aud });
    s.push({ id: 'albums', kind: 'list', list: 'albums', accent: 'aqua', palette: 'aqua', mode: 'top', shareable: true, receipts: 'albums', audio: aud });
  }

  // Listening place
  if (d.listeningPlace) {
    const aud = song(d.topTracks[4] ?? topSong);
    s.push({ id: 'place-teaser', kind: 'text', accent: 'amber', palette: 'amber', mode: 'edges', title: t('story.place.teaser'), audio: aud });
    s.push({ id: 'place', kind: 'place', accent: 'amber', palette: 'amber', mode: 'edges', shareable: true, audio: aud });
  }

  // Artists
  if (d.artistCards.length) {
    const top = d.artistCards[0];
    const aud = top.topTrack.previewUrl ? { url: top.topTrack.previewUrl, title: top.topTrack.title, artist: top.name } : bgSong;
    s.push({
      id: 'artists-teaser',
      kind: 'text',
      accent: 'lavender',
      palette: 'lavender',
      mode: 'edges',
      title: d.dataKind !== 'declared' ? t('story.artists.teaser', { n: d.totals.artists }) : t('story.artists.teaserSub'),
      sub: d.dataKind !== 'declared' ? t('story.artists.teaserSub') : undefined,
      audio: aud,
    });
    s.push({ id: 'pack', kind: 'pack', accent: 'lavender', palette: 'violet', mode: 'edges', interactive: true, shareable: true, audio: aud });
    s.push({ id: 'artist-top', kind: 'artist-top', accent: 'lavender', palette: 'lavender', mode: 'edges', shareable: true, audio: aud });
    s.push({ id: 'artists', kind: 'artist-binder', accent: 'lavender', palette: 'lavender', mode: 'top', interactive: true, shareable: true, receipts: 'artists', audio: aud });
  }

  // Audio twin
  if (d.audioTwin) {
    const aud = song(d.audioTwin.suggestion ? { ...d.audioTwin.suggestion, title: d.audioTwin.suggestion.title } : undefined) ?? bgSong;
    s.push({ id: 'twin-teaser', kind: 'text', accent: 'lime', palette: 'prism', mode: 'ripples', title: t('story.twin.teaser'), sub: t('story.twin.teaserSub'), audio: aud });
    s.push({ id: 'twin', kind: 'twin', accent: 'lime', palette: 'prism', mode: 'top', shareable: true, audio: aud });
  }

  // Time machine
  if (d.timeMachine.length) {
    s.push({ id: 'tm-teaser', kind: 'text', accent: 'white', palette: 'violet', mode: 'warp', title: t('story.timeMachine.teaser'), sub: t('story.timeMachine.teaserSub'), audio: bgSong });
    s.push({ id: 'tm', kind: 'time-machine', accent: 'lime', palette: 'prism', mode: 'edges', interactive: true, shareable: true, audio: bgSong });
  }

  s.push({ id: 'summary', kind: 'summary', accent: 'lime', palette: 'lime', mode: 'edges', interactive: true, selfAdvance: true, audio: bgSong });

  return s.map((slide) => ({ ...slide, ...TIMING[slide.kind], ...(slide.kind === 'text' ? { autoMs: readingMs(slide.title, slide.sub) } : {}) }));
}
