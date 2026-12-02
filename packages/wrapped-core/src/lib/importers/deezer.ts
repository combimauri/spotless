/**
 * Deezer GDPR export ("My personal data" > download): an .xlsx workbook (deezer-data_<id>.xlsx)
 * whose "10_listeningHistory" sheet has, in English exports:
 *   Song Title | Artist | ISRC | Album Title | IP Address | Listening Time | Platform Name | Platform Model | Date
 * French exports use Titre / Artiste / Titre de l'album / Temps d'écoute / Date d'écoute.
 * Listening Time is seconds (-1 = not recorded), Date is "YYYY-MM-DD HH:MM:SS" local wall-clock
 * time (or a real date cell). Missing values are written as "None".
 * The sheet is found by its headers, not by its name; other workbooks fall back to generic mapping.
 */
import * as XLSX from 'xlsx';
import { mapColumns, mapRows, type Mapping } from './generic';
import { headerIndex, pickColumn } from './text';
import type { ParsedFile } from './types';

const DEEZER = {
  track: ['songtitle', 'titre', 'titredumorceau', 'titredelachanson', 'tracktitle', 'title'],
  artist: ['artist', 'artiste', 'artists', 'artistes', 'artistname'],
  album: ['albumtitle', 'titredelalbum', 'album'],
  isrc: ['isrc'],
  seconds: ['listeningtime', 'tempsdecoute', 'dureedecoute', 'ecoute'],
  time: ['date', 'datedecoute', 'datedelecoute', 'listeningdate'],
} as const;

/** Columns of a Deezer listening-history header row, or null. */
export function deezerMapping(header: readonly unknown[]): Mapping | null {
  const idx = headerIndex(header);
  const track = pickColumn(idx, DEEZER.track);
  const artist = pickColumn(idx, DEEZER.artist);
  const time = pickColumn(idx, DEEZER.time);
  const isrc = pickColumn(idx, DEEZER.isrc);
  const seconds = pickColumn(idx, DEEZER.seconds);
  if (track < 0 || artist < 0 || time < 0) return null;
  // Distinguish from any spreadsheet with title/artist/date: Deezer always has ISRC or Listening Time.
  if (isrc < 0 && seconds < 0) return null;
  return { track, artist, album: pickColumn(idx, DEEZER.album), time, isrc, seconds, ms: -1, skipped: -1, timeIsEnd: false, zoneless: 'local' };
}

/** Look for the header in the first rows (some sheets have a title line above it). */
function findHeader(rows: unknown[][], map: (h: unknown[]) => Mapping | null): { at: number; mapping: Mapping } | null {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const mapping = map(rows[i]);
    if (mapping) return { at: i, mapping };
  }
  return null;
}

/**
 * Parse a workbook. Returns a Deezer result when a listening-history sheet is found, otherwise
 * a generic result for the first sheet with recognizable columns, otherwise null.
 */
export function parseWorkbook(data: Uint8Array): ParsedFile | null {
  const wb = XLSX.read(data, { type: 'array', cellDates: true, dense: true });
  const sheets = wb.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false }),
  }));
  // Prefer sheets whose name mentions listening history, but decide by headers.
  sheets.sort((a, b) => Number(/listen|ecoute|écoute|history/i.test(b.name)) - Number(/listen|ecoute|écoute|history/i.test(a.name)));
  for (const s of sheets) {
    const found = findHeader(s.rows, deezerMapping);
    if (found) return mapRows(s.rows.slice(found.at + 1), found.mapping, 'deezer');
  }
  for (const s of sheets) {
    const found = findHeader(s.rows, mapColumns);
    if (found) return mapRows(s.rows.slice(found.at + 1), found.mapping, 'generic-csv');
  }
  return null;
}
