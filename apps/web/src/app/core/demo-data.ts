import type { WrappedData } from '@spotless/wrapped-core';

/**
 * Demo Wrapped with fictional artists and procedurally generated cover art,
 * used for the "See an example" button and for visual development.
 */

const PALS = [
  ['#cded74', '#4b4ad8', '#1f1f1f'],
  ['#f7948b', '#352f67', '#fec76a'],
  ['#a1a2f7', '#14385a', '#aff4f6'],
  ['#4fc5cc', '#2a1f5c', '#f7948b'],
  ['#fec76a', '#c2465e', '#1f1f1f'],
  ['#aff4f6', '#4a3896', '#cded74'],
];

/** Abstract cover: blobs + rings, deterministic from a seed. */
export function generatedCover(seed: number, round = false): string {
  const [a, b, c] = PALS[seed % PALS.length];
  const r = (k: number) => ((Math.sin(seed * 97.13 + k * 13.7) + 1) / 2);
  const blobs = Array.from({ length: 4 }, (_, i) =>
    `<circle cx="${(r(i) * 100).toFixed(1)}" cy="${(r(i + 9) * 100).toFixed(1)}" r="${(18 + r(i + 4) * 34).toFixed(1)}" fill="${i % 2 ? a : c}" opacity=".9"/>`,
  ).join('');
  const rings = Array.from({ length: 5 }, (_, i) =>
    `<circle cx="${(30 + r(20) * 40).toFixed(1)}" cy="${(30 + r(21) * 40).toFixed(1)}" r="${8 + i * 9}" fill="none" stroke="${a}" stroke-width="2.2" opacity="${(0.7 - i * 0.12).toFixed(2)}"/>`,
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><filter id="b"><feGaussianBlur stdDeviation="7"/></filter>${round ? '<clipPath id="c"><circle cx="50" cy="50" r="50"/></clipPath>' : ''}</defs><g ${round ? 'clip-path="url(#c)"' : ''}><rect width="100" height="100" fill="${b}"/><g filter="url(#b)">${blobs}</g>${rings}</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const months = (peak: number, base = 20) => Array.from({ length: 12 }, (_, i) => Math.max(2, Math.round(base * (1 - Math.abs(i - peak) / 9) + ((i * 7) % 5))));

const ARTISTS = [
  { name: 'Luna Vértice', genres: ['Dream Pop', 'Indie Pop'] },
  { name: 'Los Satélites', genres: ['Reggaeton', 'Latin Pop'] },
  { name: 'NOVA KID', genres: ['Hyperpop', 'Electropop'] },
  { name: 'Marea Alta', genres: ['Indie Rock', 'Alternative'] },
  { name: 'Kairo & The Static', genres: ['Neo Soul', 'R&B'] },
];
const TRACKS = [
  { title: 'Noches de Neón', artist: 'Luna Vértice' },
  { title: 'Perreo Orbital', artist: 'Los Satélites' },
  { title: 'glitter.exe', artist: 'NOVA KID' },
  { title: 'Sal en la Herida', artist: 'Marea Alta' },
  { title: 'Slow Burn', artist: 'Kairo & The Static' },
];
const ALBUMS = [
  { title: 'Horizonte Líquido', artist: 'Luna Vértice' },
  { title: 'Gravedad Cero', artist: 'Los Satélites' },
  { title: 'LOADING…', artist: 'NOVA KID' },
  { title: 'Faro', artist: 'Marea Alta' },
  { title: 'Static Hearts', artist: 'Kairo & The Static' },
];

const extraTracks = [
  'Cristal', 'Velocidad', 'Mil Lunas', 'Error 404', 'Brisa', 'Cometa', 'Ruido Blanco', 'Arcoíris Roto', 'Pulso', 'Aurora',
  'Desierto', 'Sirenas', 'Bucle', 'Medianoche', 'Eco',
];

export function demoWrapped(year = new Date().getFullYear(), displayName = 'Alex'): WrappedData {
  const topTracks = [...TRACKS, ...extraTracks.map((title, i) => ({ title, artist: ARTISTS[i % 5].name }))].map((t, i) => ({
    rank: i + 1,
    key: `demo-t-${i}`,
    title: t.title,
    artist: t.artist,
    artworkUrl: generatedCover(i + 1),
    plays: Math.round(212 / (1 + i * 0.32)),
    minutes: Math.round(640 / (1 + i * 0.32)),
    months: months((i * 5) % 12),
    peakMonth: (i * 5) % 12 === 0 ? 0 : (i * 5) % 12,
    firstPlayedAt: new Date(year, (i * 3) % 11, 3 + i).getTime(),
  }));
  const topArtists = [...ARTISTS, ...['Velvet Coyote', 'Ámbar', 'Pixel Rojo', 'Hija del Sol', 'The Low Tides', 'Brisa Norte', 'DJ Lagartija', 'Coral Coral', 'Oro Fino', 'Nébula', 'Río Verde', 'Las Polillas', 'Señal Débil', 'Quasar', 'Mantarraya'].map((name) => ({ name, genres: ['Indie'] }))].map((a, i) => ({
    rank: i + 1,
    key: `demo-a-${i}`,
    name: a.name,
    imageUrl: generatedCover(i + 30, true),
    genres: a.genres,
    plays: Math.round(980 / (1 + i * 0.4)),
    minutes: Math.round(3100 / (1 + i * 0.4)),
    months: months((i * 4) % 12, 60),
    peakMonth: (i * 4) % 12,
    share: 0.16 / (1 + i * 0.4),
  }));
  const topAlbums = [...ALBUMS, ...['Ola Lenta', 'Fantasma', 'Satélite II', 'Fiebre', 'Postales'].map((title, i) => ({ title, artist: ARTISTS[i % 5].name }))].map((al, i) => ({
    rank: i + 1,
    key: `demo-al-${i}`,
    title: al.title,
    artist: al.artist,
    artworkUrl: generatedCover(i + 60),
    plays: Math.round(400 / (1 + i * 0.35)),
    minutes: Math.round(1500 / (1 + i * 0.35)),
    months: months((i * 2) % 12, 30),
    peakMonth: (i * 2) % 12,
  }));
  const genres = ['Reggaeton', 'Dream Pop', 'Indie Rock', 'Hyperpop', 'Neo Soul', 'Latin Pop', 'Alternative', 'R&B', 'Electropop', 'Indie Pop'];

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
    firstTrack: { ...topTracks[6], playedAt: new Date(year, 0, 1, 0, 14).getTime() },
    topTracks,
    topArtists,
    topAlbums,
    topGenres: genres.map((name, i) => ({ rank: i + 1, name, share: 0.2 / (1 + i * 0.5), sampleTrackKey: topTracks[i % topTracks.length].key })),
    listeningAge: { age: 24, eraStart: 2015, eraEnd: 2019, previousAge: 27 },
    soundStatus: { id: 'love-triangle', stat: { kind: 'top-two-share', value: 27, artist: 'Luna Vértice & Los Satélites' } },
    listeningPlace: { id: 'night-taxi', descriptors: ['late-night', 'Reggaeton', 'Dream Pop'] },
    artistCards: topArtists.slice(0, 5).map((a, i) => ({
      rank: i + 1,
      artistKey: a.key,
      name: a.name,
      imageUrl: a.imageUrl,
      firstPlayedAt: new Date(year - 3 + (i % 3), (i * 4) % 12, 9).getTime(),
      topTrack: { title: topTracks[i].title, artworkUrl: topTracks[i].artworkUrl },
      distinctTracks: 84 - i * 11,
      days: 211 - i * 23,
      minutes: a.minutes,
      power: 987 - i * 71,
    })),
    timeMachine: [
      { year: year - 3, minutes: 21_870, topArtist: { name: 'Marea Alta', imageUrl: generatedCover(33, true) }, topTrack: { title: 'Faro', artist: 'Marea Alta', artworkUrl: generatedCover(63) } },
      { year: year - 2, minutes: 30_442, topArtist: { name: 'NOVA KID', imageUrl: generatedCover(32, true) }, topTrack: { title: 'glitter.exe', artist: 'NOVA KID', artworkUrl: generatedCover(3) } },
      { year: year - 1, minutes: 39_015, topArtist: { name: 'Los Satélites', imageUrl: generatedCover(31, true) }, topTrack: { title: 'Perreo Orbital', artist: 'Los Satélites', artworkUrl: generatedCover(2) } },
    ],
    audioTwin: {
      country: 'Chile',
      sharedArtists: ['Luna Vértice', 'Marea Alta', 'NOVA KID'],
      sharedGenre: 'Dream Pop',
      similarity: 0.82,
      suggestion: { title: 'Planeta Lento', artist: 'Hija del Sol', artworkUrl: generatedCover(91) },
    },
  };
}
