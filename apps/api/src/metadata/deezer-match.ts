import { normalizeArtist, normalizeText, normalizeTitle, similarity } from '../common/text';

/** Subset of a Deezer track object (search results). */
export interface DeezerTrack {
  id: number;
  title: string;
  title_short?: string;
  title_version?: string;
  duration?: number;
  preview?: string;
  rank?: number;
  artist: { id: number; name: string; picture_xl?: string };
  album: { id: number; title: string; cover_xl?: string };
}

/** Subset of a Deezer artist object. */
export interface DeezerArtist {
  id: number;
  name: string;
  picture_xl?: string;
  nb_fan?: number;
}

export interface TrackQuery {
  title: string;
  artist: string;
}

const VERSION_WORDS = [
  'live',
  'karaoke',
  'instrumental',
  'acoustic',
  'remix',
  'cover',
  'sped up',
  'slowed',
  'reverb',
  'tribute',
  'demo',
  'acapella',
  'made famous',
  'in the style of',
];

function versionWords(value: string): Set<string> {
  const n = ` ${normalizeText(value)} `;
  return new Set(VERSION_WORDS.filter((w) => n.includes(` ${w} `)));
}

export function artistSimilarity(a: string, b: string): number {
  return Math.max(similarity(normalizeArtist(a), normalizeArtist(b)), similarity(normalizeText(a), normalizeText(b)));
}

export function titleSimilarity(a: string, b: string): number {
  return Math.max(similarity(normalizeTitle(a), normalizeTitle(b)), similarity(normalizeText(a), normalizeText(b)));
}

/** Score 0-1 for a candidate; 0 when artist or title is clearly different. */
export function scoreTrackCandidate(query: TrackQuery, candidate: { title: string; artist: string; extra?: string }): number {
  const artistSim = artistSimilarity(query.artist, candidate.artist);
  const titleSim = titleSimilarity(query.title, candidate.title);
  if (artistSim < 0.5 || titleSim < 0.5) return 0;
  let score = 0.55 * titleSim + 0.45 * artistSim;
  const wanted = versionWords(query.title);
  const got = versionWords(`${candidate.title} ${candidate.extra ?? ''} ${candidate.artist}`);
  for (const w of got) if (!wanted.has(w)) score -= 0.15;
  return Math.max(0, score);
}

/** Pick the Deezer search result that best matches the requested title/artist. */
export function pickBestDeezerTrack(
  query: TrackQuery,
  candidates: DeezerTrack[],
  minScore = 0.6,
): { track: DeezerTrack; score: number } | null {
  let best: { track: DeezerTrack; score: number } | null = null;
  candidates.forEach((track, index) => {
    if (!track?.title || !track.artist?.name) return;
    const title = [track.title, track.title_short].filter(Boolean) as string[];
    let score = Math.max(
      ...title.map((t) => scoreTrackCandidate(query, { title: t, artist: track.artist.name, extra: track.title_version })),
    );
    if (score <= 0) return;
    if (!track.preview) score -= 0.01;
    score -= index * 0.002; // keep Deezer relevance as tie-breaker
    if (!best || score > best.score) best = { track, score };
  });
  const result = best as { track: DeezerTrack; score: number } | null;
  return result && result.score >= minScore ? result : null;
}

/** Pick the Deezer artist whose name matches best (popularity breaks near-ties). */
export function pickBestDeezerArtist(name: string, candidates: DeezerArtist[], minSimilarity = 0.8): DeezerArtist | null {
  let best: { artist: DeezerArtist; score: number } | null = null;
  for (const artist of candidates) {
    if (!artist?.name) continue;
    const sim = artistSimilarity(name, artist.name);
    if (sim < minSimilarity) continue;
    const score = sim + 0.01 * Math.log10((artist.nb_fan ?? 0) + 1);
    if (!best || score > best.score) best = { artist, score };
  }
  return best?.artist ?? null;
}

/** Deezer serves a generic silhouette for artists without picture; treat it as missing. */
export function usableDeezerImage(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  if (/\/images\/(artist|cover)\/\//.test(url)) return undefined;
  return url;
}
