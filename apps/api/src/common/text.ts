/** Text helpers for fuzzy matching upstream search results. */

const NOISE_PAREN_RE =
  /\s*[([][^)\]]*(feat\.?|ft\.?|featuring|with|remaster(ed)?|official|video|audio|lyrics?|explicit|clean|radio edit|version|mono|stereo)[^)\]]*[)\]]/gi;
const DASH_SUFFIX_RE = /\s+[-–—]\s+.*(remaster(ed)?|version|edit|mono|stereo|live|mix).*$/i;
const FEAT_TAIL_RE = /\s+(feat\.?|ft\.?|featuring)\s+.*$/i;

/** Lowercase, strip diacritics and punctuation. */
export function normalizeText(value: string | undefined | null): string {
  return (value ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`´]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Remove "(feat. X)", "- Remastered 2011", "(Official Video)"… then normalize. */
export function normalizeTitle(value: string | undefined | null): string {
  return normalizeText(
    (value ?? '').replace(NOISE_PAREN_RE, ' ').replace(DASH_SUFFIX_RE, '').replace(FEAT_TAIL_RE, ''),
  );
}

/** Primary artist of a credit like "A, B" / "A & B" / "A feat. B", normalized. */
export function normalizeArtist(value: string | undefined | null): string {
  const first = (value ?? '')
    .replace(/\s*-\s*topic\s*$/i, '')
    .split(/\s*(?:,|;|\s+feat\.?\s+|\s+ft\.?\s+|\s+featuring\s+|\s+x\s+|\s+&\s+)\s*/i)[0];
  return normalizeText(first || value);
}

function bigrams(value: string): Map<string, number> {
  const s = value.replace(/\s+/g, ' ');
  const map = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const bg = s.slice(i, i + 2);
    map.set(bg, (map.get(bg) ?? 0) + 1);
  }
  return map;
}

/** Similarity 0-1 between two already-normalized strings (Sørensen–Dice on bigrams, with exact/containment shortcuts). */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const compactA = a.replace(/\s+/g, '');
  const compactB = b.replace(/\s+/g, '');
  if (compactA === compactB) return 0.98;
  if (a.length < 2 || b.length < 2) return 0;
  const ba = bigrams(a);
  const bb = bigrams(b);
  let overlap = 0;
  for (const [bg, count] of ba) overlap += Math.min(count, bb.get(bg) ?? 0);
  const dice = (2 * overlap) / (a.length - 1 + (b.length - 1));
  // "song" vs "song pt 2" style containment gets a floor, but stays below exact.
  const contained = ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `);
  if (!contained) return dice;
  return Math.max(dice, 0.7 + 0.25 * (Math.min(a.length, b.length) / Math.max(a.length, b.length)));
}
