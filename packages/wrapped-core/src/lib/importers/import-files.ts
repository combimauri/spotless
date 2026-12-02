import { yearsIn } from '../aggregate';
import type { Play } from '../types';
import { detectAppleKind, importApple, type AppleTable } from './apple-music';
import { parseWorkbook } from './deezer';
import {
  detectAmazonKind,
  importAmazon,
  jsonToRows,
  mapColumns,
  mapRows,
  type AmazonTable,
} from './generic';
import { decodeText, nextTick, parseCsv } from './text';
import type { DetectedFile, ImportFile, ImportProgress, ImportResult, LeafFile, ParsedFile } from './types';
import { isTakeoutActivity, isTakeoutHtml, parseYouTubeHtml, parseYouTubeJson } from './youtube-music';
import { expandFiles, isXlsxZip } from './zip';

/** Files inside Apple's export that must never go through the generic mapper (library dumps etc.). */
const APPLE_PATH = /apple[ _]music|apple[ _]media[ _]services/i;

interface Collector {
  plays: Play[];
  detected: DetectedFile[];
  warnings: string[];
  apple: AppleTable[];
  amazon: AmazonTable[];
}

function addParsed(c: Collector, leaf: LeafFile, parsed: ParsedFile) {
  for (const p of parsed.plays) c.plays.push(p);
  for (const w of parsed.warnings) c.warnings.push(`${leaf.name}: ${w}`);
  c.detected.push({ source: parsed.source, fileName: leaf.name, plays: parsed.plays.length });
}

/** Classify one leaf file and parse it. Returns false when it was not recognized. */
function handleLeaf(c: Collector, leaf: LeafFile): boolean {
  if (/\.(xlsx|xlsm|xls)$/i.test(leaf.name) || isXlsxZip(leaf.data)) {
    const parsed = parseWorkbook(leaf.data);
    if (!parsed) return false;
    addParsed(c, leaf, parsed);
    return true;
  }

  const text = decodeText(leaf.data);
  const head = text.trimStart().slice(0, 1);

  if (head === '[' || head === '{') {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return false;
    }
    if (isTakeoutActivity(json)) {
      const parsed = parseYouTubeJson(json);
      if (parsed.plays.length === 0) {
        if (parsed.watchEntries > 0 && leaf.topLevel) c.warnings.push(`${leaf.name}: no YouTube Music plays found (only regular YouTube videos).`);
        return parsed.watchEntries > 0;
      }
      addParsed(c, leaf, parsed);
      return true;
    }
    if (!leaf.topLevel && APPLE_PATH.test(leaf.path)) return false;
    const rows = jsonToRows(json);
    const mapping = rows ? mapColumns(rows[0]) : null;
    if (!rows || !mapping) return false;
    addParsed(c, leaf, mapRows(rows.slice(1), mapping, 'generic-csv'));
    return true;
  }

  if (head === '<') {
    if (!isTakeoutHtml(text)) return false;
    const parsed = parseYouTubeHtml(text);
    if (parsed.plays.length === 0) {
      if (parsed.watchEntries > 0 && leaf.topLevel) c.warnings.push(`${leaf.name}: no YouTube Music plays found (only regular YouTube videos).`);
      return parsed.watchEntries > 0;
    }
    addParsed(c, leaf, parsed);
    return true;
  }

  const rows = parseCsv(text);
  if (rows.length === 0) return false;
  const header = rows[0];
  const appleKind = detectAppleKind(header);
  if (appleKind) {
    c.apple.push({ fileName: leaf.name, kind: appleKind, rows });
    return true;
  }
  const amazonKind = detectAmazonKind(header);
  if (amazonKind) {
    c.amazon.push({ fileName: leaf.name, kind: amazonKind, rows });
    return true;
  }
  if (!leaf.topLevel && APPLE_PATH.test(leaf.path)) return false;
  const mapping = mapColumns(header);
  if (!mapping) return false;
  addParsed(c, leaf, mapRows(rows.slice(1), mapping, 'generic-csv'));
  return true;
}

/** Drop plays with the same track + artist + playedAt (case/space-insensitive), keeping the first. */
export function dedupePlays(plays: Play[]): Play[] {
  const seen = new Set<string>();
  const out: Play[] = [];
  for (const p of plays) {
    const key = `${p.track.trim().toLowerCase()}\u0001${p.artist.trim().toLowerCase()}\u0001${p.playedAt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

/**
 * Import listening history from export files and/or .zip archives (nested zips are expanded).
 * Formats are detected by content: Apple Music privacy export CSVs, YouTube Music Takeout
 * (JSON or HTML), Deezer GDPR .xlsx, Amazon Music export, Spotify JSON and any
 * CSV/JSON with recognizable artist/track/time columns. Browser- and Web Worker-safe.
 */
export async function importFiles(files: ImportFile[], onProgress?: (p: ImportProgress) => void): Promise<ImportResult> {
  const c: Collector = { plays: [], detected: [], warnings: [], apple: [], amazon: [] };
  const leaves = expandFiles(files, c.warnings);
  const total = leaves.length;
  for (let i = 0; i < leaves.length; i++) {
    const leaf = leaves[i];
    try {
      const recognized = handleLeaf(c, leaf);
      if (!recognized && leaf.topLevel) c.warnings.push(`${leaf.name}: not recognized as a listening history file.`);
    } catch {
      c.warnings.push(`${leaf.name}: could not be read.`);
    }
    onProgress?.({ file: leaf.name, done: i + 1, total });
    await nextTick();
  }

  if (c.apple.length > 0) {
    const apple = importApple(c.apple);
    for (const p of apple.plays) c.plays.push(p);
    c.detected.push(...apple.detected);
    c.warnings.push(...apple.warnings);
  }
  if (c.amazon.length > 0) {
    const amazon = importAmazon(c.amazon);
    for (const p of amazon.plays) c.plays.push(p);
    c.detected.push(...amazon.detected);
    c.warnings.push(...amazon.warnings);
  }

  const before = c.plays.length;
  const plays = dedupePlays(c.plays).sort((a, b) => a.playedAt - b.playedAt);
  const dupes = before - plays.length;
  if (dupes > 0) c.warnings.push(`${dupes.toLocaleString('en-US')} duplicate ${dupes === 1 ? 'play' : 'plays'} removed.`);
  if (plays.length === 0) c.warnings.push('No listening history was found in the selected files.');

  return { plays, detected: c.detected, warnings: c.warnings, years: yearsIn(plays) };
}
