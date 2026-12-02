import { parse } from 'papaparse';

/** Decode bytes as text: UTF-8 by default, UTF-16 when a BOM says so. The BOM is dropped. */
export function decodeText(data: Uint8Array): string {
  if (data.length >= 2 && data[0] === 0xff && data[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(data.subarray(2));
  }
  if (data.length >= 2 && data[0] === 0xfe && data[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(data.subarray(2));
  }
  const text = new TextDecoder('utf-8').decode(data);
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Header key used for matching: lowercase, accents and punctuation removed ("Song Name" -> "songname"). */
export function headerKey(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Parse delimited text into rows. Papa Parse guesses the delimiter (`,` `;` `\t` `|`),
 * and handles quoted fields with embedded delimiters and newlines.
 */
export function parseCsv(text: string): string[][] {
  const result = parse<string[]>(text, {
    skipEmptyLines: 'greedy',
    delimiter: '',
    delimitersToGuess: [',', ';', '\t', '|'],
  });
  return result.data;
}

/** Map header keys to column indexes (first occurrence wins). */
export function headerIndex(header: readonly unknown[]): Map<string, number> {
  const map = new Map<string, number>();
  header.forEach((h, i) => {
    const key = headerKey(h);
    if (key && !map.has(key)) map.set(key, i);
  });
  return map;
}

/** First column index whose key is in `candidates` (in candidate order), or -1. */
export function pickColumn(index: Map<string, number>, candidates: readonly string[]): number {
  for (const c of candidates) {
    const i = index.get(c);
    if (i !== undefined) return i;
  }
  return -1;
}

/** Trimmed cell text, '' for missing values (including Python-style "None" / "null"). */
export function cellText(row: readonly unknown[], i: number): string {
  if (i < 0) return '';
  const v = row[i];
  if (v === undefined || v === null) return '';
  const s = (v instanceof Date ? v.toISOString() : String(v)).trim();
  return s === 'None' || s === 'null' || s === 'NULL' ? '' : s;
}

/** Number from a cell, or undefined when empty/invalid. Accepts "1,234" and "1.234,5" loosely. */
export function cellNumber(row: readonly unknown[], i: number): number | undefined {
  if (i < 0) return undefined;
  const v = row[i];
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  const s = cellText(row, i).replace(/\s/g, '');
  if (!s) return undefined;
  let n = Number(s);
  if (!Number.isFinite(n)) n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

/** Yield to the event loop so progress callbacks can paint (works in workers and Node). */
export function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function plural(n: number, word: string, pluralWord = `${word}s`): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? word : pluralWord}`;
}
