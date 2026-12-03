/**
 * Country-based "sound twin" (pure functions, no I/O).
 *
 * Each country gets a listening profile from its official chart (artists and genres,
 * weighted by chart position). A Wrapped is compared with every profile; the closest
 * country becomes the twin: "your sound twin listens from Chile", with the artists
 * you share and a popular song there that isn't in your top.
 */
import { artistKey, trackKey } from '@spotless/wrapped-core';
import type { WrappedData } from '@spotless/wrapped-core';

export type Weights = Record<string, number>;

export interface ChartTrack {
  rank: number;
  title: string;
  artist: string;
  artistKey: string;
  deezerId: number;
  hasPreview: boolean;
  artworkUrl?: string;
  genres: string[];
}

export interface CountryProfile {
  country: string;
  /** artistKey → weight (sum of position weights of their songs). */
  artists: Weights;
  /** artistKey → display name. */
  artistNames: Record<string, string>;
  /** lowercase genre → weight. */
  genres: Weights;
  tracks: ChartTrack[];
}

export interface RawChartTrack {
  title: string;
  artist: string;
  deezerId: number;
  hasPreview: boolean;
  artworkUrl?: string;
  genres: string[];
}

/** Same rank weighting as playlist mode: #1 counts most, long tail still counts. */
export const positionWeight = (rank: number) => 1 / Math.pow(rank, 0.7);

export function buildCountryProfile(country: string, tracks: RawChartTrack[]): CountryProfile {
  const artists: Weights = {};
  const artistNames: Record<string, string> = {};
  const genres: Weights = {};
  const out: ChartTrack[] = [];
  tracks.forEach((t, i) => {
    const rank = i + 1;
    const w = positionWeight(rank);
    const key = artistKey(t.artist);
    artists[key] = (artists[key] ?? 0) + w;
    artistNames[key] ??= t.artist;
    for (const g of t.genres) {
      const name = g.toLowerCase();
      genres[name] = (genres[name] ?? 0) + w;
    }
    out.push({ rank, ...t, artistKey: key, genres: t.genres.map((g) => g.toLowerCase()) });
  });
  return { country, artists, artistNames, genres, tracks: out };
}

export function cosine(a: Weights, b: Weights): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [k, v] of Object.entries(a)) {
    na += v * v;
    if (b[k]) dot += v * b[k];
  }
  for (const v of Object.values(b)) nb += v * v;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Artist and genre vectors of a Wrapped (shares when measured, position weights otherwise). */
export function wrappedVectors(data: Pick<WrappedData, 'topArtists' | 'topGenres'>): { artists: Weights; genres: Weights } {
  const artists: Weights = {};
  data.topArtists.slice(0, 30).forEach((a, i) => {
    artists[a.key] = a.share > 0 ? a.share : positionWeight(i + 1);
  });
  const genres: Weights = {};
  data.topGenres.slice(0, 15).forEach((g, i) => {
    genres[g.name.toLowerCase()] = g.share > 0 ? g.share : positionWeight(i + 1);
  });
  return { artists, genres };
}

export const ARTIST_WEIGHT = 0.35;
export const GENRE_WEIGHT = 0.65;

export interface CountryMatch {
  profile: CountryProfile;
  similarity: number;
  sharedArtists: string[];
  sharedGenre?: string;
  suggestion?: ChartTrack;
}

/**
 * Closest country to a Wrapped. `excludeCountry` (the visitor's own country, when known)
 * is skipped so the twin lives somewhere else in the world.
 */
export function matchCountry(
  data: Pick<WrappedData, 'topArtists' | 'topGenres' | 'topTracks'>,
  profiles: CountryProfile[],
  excludeCountry?: string,
): CountryMatch | undefined {
  const user = wrappedVectors(data);
  if (!Object.keys(user.artists).length && !Object.keys(user.genres).length) return undefined;

  let best: { profile: CountryProfile; similarity: number } | undefined;
  for (const profile of profiles) {
    if (excludeCountry && profile.country === excludeCountry.toUpperCase()) continue;
    if (!profile.tracks.length) continue;
    const similarity = ARTIST_WEIGHT * cosine(user.artists, profile.artists) + GENRE_WEIGHT * cosine(user.genres, profile.genres);
    if (!best || similarity > best.similarity) best = { profile, similarity };
  }
  if (!best || best.similarity <= 0) return undefined;
  const { profile } = best;

  // Artists you share with that country, in your order.
  const sharedArtists = data.topArtists.filter((a) => profile.artists[a.key]).slice(0, 3).map((a) => a.name);

  // The genre contributing the most to the match, with your spelling.
  let sharedGenre: string | undefined;
  let bestGenre = 0;
  for (const g of data.topGenres.slice(0, 15)) {
    const score = (user.genres[g.name.toLowerCase()] ?? 0) * (profile.genres[g.name.toLowerCase()] ?? 0);
    if (score > bestGenre) {
      bestGenre = score;
      sharedGenre = g.name;
    }
  }

  // A popular song there to discover. We only know your top 20 songs, so a song by one of
  // your own artists may well be one you already play: prefer artists you don't listen to
  // (in your genres), then shared artists, then anything popular there.
  const mine = new Set(data.topTracks.map((t) => trackKey(t.artist, t.title)));
  const myArtists = new Set(data.topArtists.map((a) => a.key));
  const myGenres = new Set(data.topGenres.slice(0, 5).map((g) => g.name.toLowerCase()));
  const fresh = profile.tracks.filter((t) => !mine.has(trackKey(t.artist, t.title)) && t.hasPreview);
  const suggestion =
    fresh.find((t) => !myArtists.has(t.artistKey) && t.genres.some((g) => myGenres.has(g))) ??
    fresh.find((t) => myArtists.has(t.artistKey)) ??
    fresh.find((t) => !myArtists.has(t.artistKey)) ??
    fresh[0] ??
    profile.tracks.find((t) => !mine.has(trackKey(t.artist, t.title)));

  return { profile, similarity: Math.min(1, best.similarity), sharedArtists, sharedGenre, suggestion };
}
