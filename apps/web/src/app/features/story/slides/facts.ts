/**
 * One fact per item for a countdown, never the same kind twice. Pass the items best-first
 * (#1 first) so the top of the ranking gets the strongest facts. Each item lists the
 * kinds it qualifies for (best first) and gets the first one not used yet. Items with
 * nothing new left to say get no fact rather than a repeat.
 */
export function distinctFacts<T, K extends string>(items: T[], kinds: (item: T) => K[]): Map<T, K> {
  const used = new Set<K>();
  const out = new Map<T, K>();
  for (const item of items) {
    const kind = kinds(item).find((k) => !used.has(k));
    if (!kind) continue;
    used.add(kind);
    out.set(item, kind);
  }
  return out;
}

/** Months (0-11) with at least one play. */
export const activeMonths = (months: number[]) => months.filter((m) => m > 0).length;

/** True when the peak month holds a clear share of all plays. */
export const hasPeakMonth = (months: number[], peak: number, plays: number) => plays >= 6 && (months[peak] ?? 0) / plays >= 0.35;
