import type { AudioTwin, WrappedData } from '@spotless/wrapped-core';

export type ArtistVector = Record<string, number>;

export const TWIN_THRESHOLD = 0.15;
export const MIN_WRAPS_FOR_PERCENT = 20;

/** Top artist keys -> weight (share of plays when known, else 1/rank). */
export function artistVectorFrom(data: Pick<WrappedData, 'topArtists'>, max = 20): ArtistVector {
  const vector: ArtistVector = {};
  for (const artist of (data.topArtists ?? []).slice(0, max)) {
    if (!artist?.key) continue;
    const weight = artist.share > 0 ? artist.share : 1 / Math.max(1, artist.rank || 1);
    vector[artist.key] = (vector[artist.key] ?? 0) + weight;
  }
  return vector;
}

export function cosineSimilarity(a: ArtistVector, b: ArtistVector): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of Object.entries(a)) {
    normA += v * v;
    const w = b[k];
    if (w) dot += v * w;
  }
  for (const v of Object.values(b)) normB += v * v;
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface TwinCandidate {
  id: string;
  artistVector: ArtistVector;
}

/** Most similar candidate above the threshold (ties: first one wins). */
export function pickTwin<T extends TwinCandidate>(
  mine: ArtistVector,
  candidates: T[],
  threshold = TWIN_THRESHOLD,
): { candidate: T; similarity: number } | null {
  let best: { candidate: T; similarity: number } | null = null;
  for (const candidate of candidates) {
    const sim = cosineSimilarity(mine, candidate.artistVector ?? {});
    if (sim >= threshold && (!best || sim > best.similarity)) best = { candidate, similarity: sim };
  }
  return best;
}

/** Anonymous twin descriptor: never includes the twin's slug, name or user. */
export function buildAudioTwin(
  mine: Pick<WrappedData, 'topArtists' | 'topGenres' | 'topTracks'>,
  twin: Pick<WrappedData, 'topArtists' | 'topGenres' | 'topTracks'>,
  similarity: number,
  twinCountry?: string | null,
): AudioTwin {
  const twinArtistKeys = new Set((twin.topArtists ?? []).map((a) => a.key));
  const sharedArtists = [...(mine.topArtists ?? [])]
    .sort((a, b) => a.rank - b.rank)
    .filter((a) => twinArtistKeys.has(a.key))
    .slice(0, 3)
    .map((a) => a.name);

  const twinGenres = new Set((twin.topGenres ?? []).map((g) => g.name.toLowerCase()));
  const sharedGenre = [...(mine.topGenres ?? [])]
    .sort((a, b) => a.rank - b.rank)
    .find((g) => twinGenres.has(g.name.toLowerCase()))?.name;

  const myTrackKeys = new Set((mine.topTracks ?? []).map((t) => t.key));
  const myTrackNames = new Set((mine.topTracks ?? []).map((t) => `${t.artist}::${t.title}`.toLowerCase()));
  const pick = [...(twin.topTracks ?? [])]
    .sort((a, b) => a.rank - b.rank)
    .find((t) => !myTrackKeys.has(t.key) && !myTrackNames.has(`${t.artist}::${t.title}`.toLowerCase()));

  const result: AudioTwin = {
    sharedArtists,
    similarity: Math.round(Math.min(1, Math.max(0, similarity)) * 100) / 100,
  };
  if (twinCountry) result.country = twinCountry;
  if (sharedGenre) result.sharedGenre = sharedGenre;
  if (pick) {
    result.suggestion = { title: pick.title, artist: pick.artist };
    if (pick.artworkUrl) result.suggestion.artworkUrl = pick.artworkUrl;
    if (pick.previewUrl) result.suggestion.previewUrl = pick.previewUrl;
  }
  return result;
}

/**
 * "Top X%": X = share of measured wraps with at least as many minutes as this one.
 * `fewer` = wraps with fewer minutes, `total` = all measured wraps incl. this one.
 * Undefined when fewer than MIN_WRAPS_FOR_PERCENT wraps exist.
 */
export function topPercentFrom(fewer: number, total: number, minTotal = MIN_WRAPS_FOR_PERCENT): number | undefined {
  if (total < minTotal || total <= 0) return undefined;
  const pct = Math.ceil((100 * (total - fewer)) / total);
  return Math.min(100, Math.max(1, pct));
}
