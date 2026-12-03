import type { RankedAlbum, RankedArtist, RankedTrack, WrappedData } from '@spotless/wrapped-core';
import { DEMO_ARTIST_PHOTOS, DEMO_TRACKS, DemoTrack } from './demo-catalog';

/**
 * Example Wrapped ("Ver un ejemplo"): real songs with real artwork and 30-second previews,
 * and made-up listening numbers. Also used for the cards on the home page.
 */

const PALS = [
  ['#cded74', '#4b4ad8', '#1f1f1f'],
  ['#f7948b', '#352f67', '#fec76a'],
  ['#a1a2f7', '#14385a', '#aff4f6'],
  ['#4fc5cc', '#2a1f5c', '#f7948b'],
  ['#fec76a', '#c2465e', '#1f1f1f'],
  ['#aff4f6', '#4a3896', '#cded74'],
];

/** Abstract cover: blobs + rings, deterministic from a seed (fallback when an image is missing). */
export function generatedCover(seed: number, round = false): string {
  const [a, b, c] = PALS[seed % PALS.length];
  const r = (k: number) => (Math.sin(seed * 97.13 + k * 13.7) + 1) / 2;
  const blobs = Array.from({ length: 4 }, (_, i) =>
    `<circle cx="${(r(i) * 100).toFixed(1)}" cy="${(r(i + 9) * 100).toFixed(1)}" r="${(18 + r(i + 4) * 34).toFixed(1)}" fill="${i % 2 ? a : c}" opacity=".9"/>`,
  ).join('');
  const rings = Array.from({ length: 5 }, (_, i) =>
    `<circle cx="${(30 + r(20) * 40).toFixed(1)}" cy="${(30 + r(21) * 40).toFixed(1)}" r="${8 + i * 9}" fill="none" stroke="${a}" stroke-width="2.2" opacity="${(0.7 - i * 0.12).toFixed(2)}"/>`,
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><filter id="b"><feGaussianBlur stdDeviation="7"/></filter>${round ? '<clipPath id="c"><circle cx="50" cy="50" r="50"/></clipPath>' : ''}</defs><g ${round ? 'clip-path="url(#c)"' : ''}><rect width="100" height="100" fill="${b}"/><g filter="url(#b)">${blobs}</g>${rings}</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const months = (peak: number, base = 20) =>
  Array.from({ length: 12 }, (_, i) => Math.max(2, Math.round(base * (1 - Math.abs(i - peak) / 9) + ((i * 7) % 5))));

const preview = (t: DemoTrack) => `/api/preview/deezer/${t.deezerId}`;
const keyOf = (s: string) => s.toLowerCase();
const trackKeyOf = (t: DemoTrack) => `${keyOf(t.artist)}::${keyOf(t.title)}`;

/** Genres per demo artist (for the genre ranking and the artist list). */
const ARTIST_GENRES: Record<string, string[]> = {
  'Bad Bunny': ['Reggaeton', 'Latin Music'],
  'Billie Eilish': ['Alternative', 'Pop'],
  ROSALÍA: ['Latin Music', 'Pop'],
  'KAROL G': ['Reggaeton', 'Latin Music'],
  'Arctic Monkeys': ['Alternative', 'Rock'],
  'Kendrick Lamar': ['Rap/Hip Hop'],
  'Sabrina Carpenter': ['Pop'],
  Shakira: ['Latin Music', 'Pop'],
  'Daft Punk': ['Electro', 'Dance'],
  'The Weeknd': ['R&B', 'Pop'],
  'Dua Lipa': ['Pop', 'Dance'],
  'Tame Impala': ['Alternative', 'Indie Pop'],
  'Soda Stereo': ['Rock'],
  'Taylor Swift': ['Pop'],
  'Harry Styles': ['Pop'],
  'Natalia Lafourcade': ['Latin Music'],
  Coldplay: ['Alternative', 'Rock'],
  Feid: ['Reggaeton'],
  'Olivia Rodrigo': ['Pop', 'Rock'],
  'Fleetwood Mac': ['Rock'],
};

export function demoWrapped(year = new Date().getFullYear(), displayName = 'Alex'): WrappedData {
  const twinPick = DEMO_TRACKS.find((t) => t.artist === 'Myke Towers');
  const tracks = DEMO_TRACKS.filter((t) => t !== twinPick).slice(0, 20);
  const byArtist = (name: string) => tracks.find((t) => t.artist === name);

  const topTracks: RankedTrack[] = tracks.map((t, i) => ({
    rank: i + 1,
    key: trackKeyOf(t),
    title: t.title,
    artist: t.artist,
    album: t.album,
    artworkUrl: t.artworkUrl,
    previewUrl: preview(t),
    plays: Math.round(212 / (1 + i * 0.32)),
    minutes: Math.round(640 / (1 + i * 0.32)),
    months: months((i * 5) % 12),
    peakMonth: (i * 5) % 12,
    firstPlayedAt: new Date(year, (i * 3) % 11, 3 + i).getTime(),
  }));

  const artistNames = [...new Set(tracks.map((t) => t.artist))];
  const topArtists: RankedArtist[] = artistNames.map((name, i) => ({
    rank: i + 1,
    key: keyOf(name),
    name,
    imageUrl: DEMO_ARTIST_PHOTOS[name],
    genres: ARTIST_GENRES[name] ?? [],
    plays: Math.round(980 / (1 + i * 0.4)),
    minutes: Math.round(3100 / (1 + i * 0.4)),
    months: months((i * 4) % 12, 60),
    peakMonth: (i * 4) % 12,
    share: 0.16 / (1 + i * 0.4),
  }));

  const albums = [...new Map(tracks.map((t) => [`${t.artist}::${t.album}`, t])).values()].slice(0, 10);
  const topAlbums: RankedAlbum[] = albums.map((t, i) => ({
    rank: i + 1,
    key: `${keyOf(t.artist)}::${keyOf(t.album)}`,
    title: t.album,
    artist: t.artist,
    artworkUrl: t.artworkUrl,
    plays: Math.round(400 / (1 + i * 0.35)),
    minutes: Math.round(1500 / (1 + i * 0.35)),
    months: months((i * 2) % 12, 30),
    peakMonth: (i * 2) % 12,
  }));

  const genreNames = ['Pop', 'Reggaeton', 'Latin Music', 'Alternative', 'Rock', 'Dance', 'R&B', 'Rap/Hip Hop', 'Electro', 'Indie Pop'];
  const topGenres = genreNames.map((name, i) => {
    const sample = tracks.find((t) => (ARTIST_GENRES[t.artist] ?? []).includes(name)) ?? tracks[i];
    return { rank: i + 1, name, share: 0.2 / (1 + i * 0.5), sampleTrackKey: trackKeyOf(sample) };
  });

  const first = byArtist('Fleetwood Mac') ?? tracks[0];
  const firstTrack = topTracks.find((t) => t.key === trackKeyOf(first)) ?? topTracks[0];

  const yearPick = (artist: string) => {
    const t = byArtist(artist) ?? tracks[0];
    return {
      topArtist: { name: t.artist, imageUrl: DEMO_ARTIST_PHOTOS[t.artist] },
      topTrack: { title: t.title, artist: t.artist, artworkUrl: t.artworkUrl },
    };
  };

  return {
    schemaVersion: 1,
    year,
    displayName,
    generatedAt: new Date().toISOString(),
    sources: ['youtube-music'],
    dataKind: 'measured',
    minutesListened: 48_312,
    minutesTier: 4,
    topPercent: 3,
    usersCount: 128_402,
    totals: { plays: 14_210, tracks: 2_168, artists: 642, albums: 47, genres: 118, activeDays: 341 },
    firstTrack: { ...firstTrack, playedAt: new Date(year, 0, 1, 0, 14).getTime() },
    topTracks,
    topArtists,
    topAlbums,
    topGenres,
    listeningAge: { age: 24, eraStart: 2015, eraEnd: 2019, previousAge: 27 },
    soundStatus: { id: 'love-triangle', stat: { kind: 'top-two-share', value: 27, artist: `${topArtists[0].name} & ${topArtists[1].name}` } },
    listeningPlace: { id: 'night-taxi', descriptors: ['late-night', 'Reggaeton', 'Pop'] },
    artistCards: topArtists.slice(0, 5).map((a, i) => {
      const t = byArtist(a.name) ?? tracks[i];
      return {
        rank: i + 1,
        artistKey: a.key,
        name: a.name,
        imageUrl: a.imageUrl,
        firstPlayedAt: new Date(year - 3 + (i % 3), (i * 4) % 12, 9).getTime(),
        topTrack: { title: t.title, artworkUrl: t.artworkUrl, previewUrl: preview(t) },
        distinctTracks: 84 - i * 11,
        days: 211 - i * 23,
        minutes: a.minutes,
        power: 987 - i * 71,
      };
    }),
    timeMachine: [
      { year: year - 3, minutes: 21_870, ...yearPick('Arctic Monkeys') },
      { year: year - 2, minutes: 30_442, ...yearPick('Taylor Swift') },
      { year: year - 1, minutes: 39_015, ...yearPick('Billie Eilish') },
    ],
    audioTwin: {
      countryCode: 'CL',
      sharedArtists: ['Bad Bunny', 'KAROL G', 'Feid'],
      sharedGenre: 'Reggaeton',
      similarity: 0.82,
      suggestion: twinPick
        ? { title: twinPick.title, artist: twinPick.artist, artworkUrl: twinPick.artworkUrl, previewUrl: preview(twinPick) }
        : undefined,
    },
  };
}
