import type { WrappedData } from '@spotless/wrapped-core';

export type ArtistVector = Record<string, number>;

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


/** Most similar candidate above the threshold (ties: first one wins). */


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
