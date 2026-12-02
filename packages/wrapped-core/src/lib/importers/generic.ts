/**
 * Generic tabular importer: heuristic column mapping for CSV / JSON / spreadsheet rows.
 *
 * Covers, among others:
 *  - Spotify "Extended Streaming History" JSON (ts = end of play, UTC; master_metadata_track_name,
 *    master_metadata_album_artist_name, master_metadata_album_album_name, ms_played, skipped).
 *  - Spotify "Account data" StreamingHistory*.json (endTime "YYYY-MM-DD HH:MM" UTC, artistName,
 *    trackName, msPlayed).
 *  - Amazon Music privacy export (see importAmazon).
 *  - Any CSV with recognizable artist / track / timestamp columns.
 * Header matching ignores case, spaces, punctuation and accents.
 */
import type { Play, PlaySource } from '../types';
import { cellNumber, cellText, headerIndex, headerKey, pickColumn, plural } from './text';
import { excelSerialToMs, parseTimestamp, type Zoneless } from './time';
import type { DetectedFile, ParsedFile } from './types';

const KEYS = {
  track: [
    'mastermetadatatrackname', 'trackname', 'tracktitle', 'songname', 'songtitle', 'track', 'song', 'title', 'name',
    'titre', 'titredumorceau', 'titulo', 'cancion', 'titel', 'brano', 'musica',
  ],
  artist: [
    'mastermetadataalbumartistname', 'artistname', 'artist', 'artists', 'albumartist', 'albumartistname', 'performer',
    'artiste', 'artistes', 'artista', 'interprete', 'kunstler', 'trackartist',
  ],
  album: ['mastermetadataalbumalbumname', 'albumname', 'albumtitle', 'album', 'release', 'releasename', 'titredelalbum'],
  time: [
    'ts', 'playedat', 'timestamp', 'datetime', 'date', 'time', 'endtime', 'starttime', 'listenedat', 'scrobbledat',
    'scrobbletime', 'uts', 'utc', 'dateutc', 'datetimeutc', 'playtime', 'fecha', 'fechahora', 'datum',
    'dateecoute', 'datedelecoute', 'eventstarttimestamp',
  ],
  ms: [
    'msplayed', 'playdurationms', 'playdurationmilliseconds', 'millisecondsplayed', 'durationplayedms', 'playedms',
    'consumptiondurationms', 'listeningtimems', 'listenedms',
  ],
  seconds: ['secondsplayed', 'listeningtime', 'listeningtimeseconds', 'durationseconds', 'playedseconds', 'secondslistened', 'tempsdecoute'],
  skipped: ['skipped', 'skip', 'wasskipped'],
  isrc: ['isrc'],
} as const;

/** Keys whose timestamp marks the END of the play (Spotify). */
const END_TIME_KEYS = new Set(['ts', 'endtime']);
/** Keys documented as UTC without zone suffix. */
const UTC_KEYS = new Set(['ts', 'endtime', 'uts', 'utc', 'dateutc', 'datetimeutc']);

export interface Mapping {
  track: number;
  artist: number;
  album: number;
  time: number;
  ms: number;
  seconds: number;
  skipped: number;
  isrc: number;
  /** The time column is the end of the play: playedAt = time - msPlayed. */
  timeIsEnd: boolean;
  zoneless: Zoneless;
}

/** Map a header row to columns, or null when track/artist/time can't all be found. */
export function mapColumns(header: readonly unknown[]): Mapping | null {
  const idx = headerIndex(header);
  const track = pickColumn(idx, KEYS.track);
  const artist = pickColumn(idx, KEYS.artist.filter((k) => idx.get(k) !== track));
  const time = pickColumn(idx, KEYS.time);
  if (track < 0 || artist < 0 || time < 0 || track === artist) return null;
  const timeKey = headerKey(header[time]);
  return {
    track,
    artist,
    album: pickColumn(idx, KEYS.album),
    time,
    ms: pickColumn(idx, KEYS.ms),
    seconds: pickColumn(idx, KEYS.seconds),
    skipped: pickColumn(idx, KEYS.skipped),
    isrc: pickColumn(idx, KEYS.isrc),
    timeIsEnd: END_TIME_KEYS.has(timeKey),
    zoneless: UTC_KEYS.has(timeKey) ? 'utc' : 'local',
  };
}

/** Decide day/month order for numeric dates by scanning the column. */
export function detectDayFirst(rows: readonly unknown[][], col: number): boolean {
  let dayFirst: boolean | undefined;
  const limit = Math.min(rows.length, 5000);
  for (let i = 0; i < limit && dayFirst === undefined; i++) {
    const m = /^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/.exec(cellText(rows[i], col));
    if (!m) continue;
    if (Number(m[1]) > 12) dayFirst = true;
    else if (Number(m[2]) > 12) dayFirst = false;
  }
  return dayFirst ?? true;
}

const truthy = (v: string) => /^(true|yes|1|si|sí|oui|ja)$/i.test(v);

/** Turn data rows (header excluded) into plays using a mapping. Negative durations (Deezer's -1) are unknown. */
export function mapRows(rows: readonly unknown[][], mapping: Mapping, source: PlaySource): ParsedFile {
  const dayFirst = detectDayFirst(rows, mapping.time);
  const plays: Play[] = [];
  let badTime = 0;
  for (const row of rows) {
    const track = cellText(row, mapping.track);
    const artist = cellText(row, mapping.artist);
    if (!track || !artist) continue; // podcasts, empty rows
    const raw = row[mapping.time];
    let at =
      typeof raw === 'number' && excelSerialToMs(raw) !== null
        ? excelSerialToMs(raw)
        : parseTimestamp(raw instanceof Date || typeof raw === 'number' ? raw : cellText(row, mapping.time), { zoneless: mapping.zoneless, dayFirst });
    if (at === null) {
      badTime++;
      continue;
    }
    let msPlayed: number | undefined;
    const ms = cellNumber(row, mapping.ms);
    if (ms !== undefined && ms >= 0) msPlayed = Math.round(ms);
    else {
      const secs = cellNumber(row, mapping.seconds);
      if (secs !== undefined && secs >= 0) msPlayed = Math.round(secs * 1000);
    }
    if (mapping.timeIsEnd && msPlayed !== undefined) at -= msPlayed;
    const play: Play = { track, artist, playedAt: at, source };
    const album = cellText(row, mapping.album);
    if (album) play.album = album;
    if (msPlayed !== undefined) play.msPlayed = msPlayed;
    if (mapping.skipped >= 0 && truthy(cellText(row, mapping.skipped))) play.skipped = true;
    const isrc = cellText(row, mapping.isrc).toUpperCase();
    if (/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc)) play.isrc = isrc;
    plays.push(play);
  }
  const warnings = badTime > 0 ? [`Skipped ${plural(badTime, 'row')} with an unreadable date.`] : [];
  return { source, plays, warnings };
}

/** Flatten an array of JSON objects (or { anything: [...] }) into header + rows. */
export function jsonToRows(json: unknown): unknown[][] | null {
  let list: unknown = json;
  if (list && typeof list === 'object' && !Array.isArray(list)) {
    list = Object.values(list).find((v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object');
  }
  if (!Array.isArray(list) || list.length === 0) return null;
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const item of list.slice(0, 200)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    for (const k of Object.keys(item)) {
      if (!seen.has(k)) {
        seen.add(k);
        keys.push(k);
      }
    }
  }
  if (keys.length === 0) return null;
  const rows: unknown[][] = [keys];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    rows.push(keys.map((k) => flattenValue(rec[k])));
  }
  return rows;
}

function flattenValue(v: unknown): unknown {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object' && !Array.isArray(v)) {
    // nested values: { "#text": "Artist" } or { uts: "..." }
    const o = v as Record<string, unknown>;
    if ('#text' in o) return o['#text'];
    if ('uts' in o) return o['uts'];
    if ('name' in o) return o['name'];
  }
  if (Array.isArray(v)) return v.map((x) => (x && typeof x === 'object' ? ((x as Record<string, unknown>)['name'] ?? '') : x)).join(', ');
  return v;
}

/* ------------------------------------------------------------------------ Amazon */

export type AmazonKind = 'amazon-listening' | 'amazon-library';

/**
 * Amazon Music privacy export ("Your Amazon Music data"): `listening.csv` has
 * timestamp ("YYYY-MM-DD HH:MM:SS UTC"), asin, title, artistAsin, consumptionDurationMs,
 * terminationReason, but no artist name; `library.csv` maps asin/artistAsin to artistName/albumName.
 */
export function detectAmazonKind(header: readonly unknown[]): AmazonKind | null {
  const idx = headerIndex(header);
  if (idx.has('asin') && idx.has('timestamp') && (idx.has('consumptiondurationms') || idx.has('terminationreason'))) return 'amazon-listening';
  if (idx.has('asin') && idx.has('artistname') && !idx.has('timestamp')) return 'amazon-library';
  return null;
}

export interface AmazonTable {
  fileName: string;
  kind: AmazonKind;
  rows: unknown[][];
}

export function importAmazon(tables: AmazonTable[]): { plays: Play[]; detected: DetectedFile[]; warnings: string[] } {
  const byAsin = new Map<string, { artist: string; album: string; title: string }>();
  const byArtistAsin = new Map<string, string>();
  for (const t of tables) {
    if (t.kind !== 'amazon-library') continue;
    const [header, ...rows] = t.rows;
    const idx = headerIndex(header);
    const c = {
      asin: pickColumn(idx, ['asin']),
      artistAsin: pickColumn(idx, ['artistasin']),
      artist: pickColumn(idx, ['artistname']),
      album: pickColumn(idx, ['albumname', 'albumtitle']),
      title: pickColumn(idx, ['title', 'trackname']),
    };
    for (const r of rows) {
      const artist = cellText(r, c.artist);
      if (!artist) continue;
      const asin = cellText(r, c.asin);
      if (asin) byAsin.set(asin, { artist, album: cellText(r, c.album), title: cellText(r, c.title) });
      const artistAsin = cellText(r, c.artistAsin);
      if (artistAsin) byArtistAsin.set(artistAsin, artist);
    }
  }
  const plays: Play[] = [];
  const detected: DetectedFile[] = [];
  let unresolved = 0;
  for (const t of tables) {
    if (t.kind !== 'amazon-listening') {
      detected.push({ source: 'generic-csv', fileName: t.fileName, plays: 0 });
      continue;
    }
    const [header, ...rows] = t.rows;
    const idx = headerIndex(header);
    const c = {
      asin: pickColumn(idx, ['asin']),
      artistAsin: pickColumn(idx, ['artistasin']),
      artist: pickColumn(idx, ['artistname', 'artist']),
      album: pickColumn(idx, ['albumname', 'album']),
      title: pickColumn(idx, ['title', 'trackname']),
      time: pickColumn(idx, ['timestamp']),
      ms: pickColumn(idx, ['consumptiondurationms']),
      reason: pickColumn(idx, ['terminationreason']),
    };
    let n = 0;
    for (const r of rows) {
      const reason = cellText(r, c.reason);
      if (/initfailed|error/i.test(reason)) continue;
      const playedAt = parseTimestamp(cellText(r, c.time), { zoneless: 'utc' });
      if (playedAt === null) continue;
      const lib = byAsin.get(cellText(r, c.asin));
      const track = cellText(r, c.title) || lib?.title || '';
      const artist = cellText(r, c.artist) || lib?.artist || byArtistAsin.get(cellText(r, c.artistAsin)) || '';
      if (!track) continue;
      if (!artist) {
        unresolved++;
        continue;
      }
      const play: Play = { track, artist, playedAt, source: 'generic-csv' };
      const album = cellText(r, c.album) || lib?.album;
      if (album) play.album = album;
      const ms = cellNumber(r, c.ms);
      if (ms !== undefined && ms >= 0) play.msPlayed = Math.round(ms);
      if (/skip/i.test(reason)) play.skipped = true;
      plays.push(play);
      n++;
    }
    detected.push({ source: 'generic-csv', fileName: t.fileName, plays: n });
  }
  const warnings: string[] = [];
  if (unresolved > 0) {
    warnings.push(`Skipped ${plural(unresolved, 'Amazon Music play')} with an unknown artist. Include "library.csv" from the same export to resolve artists.`);
  }
  return { plays, detected, warnings };
}
