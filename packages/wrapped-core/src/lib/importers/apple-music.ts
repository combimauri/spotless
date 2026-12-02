/**
 * Apple Music, from the privacy.apple.com data export ("Apple Media Services information").
 *
 * Files used (all inside ".../Apple Music Activity/"):
 *  - "Apple Music Play Activity.csv": one row per playback event. Exact UTC timestamps, listened
 *    ms and end reason (skips). Columns: Song Name (older: Content Name), Album Name,
 *    Artist Name (absent in exports from ~2023 on), Container Artist Name, Container Type,
 *    Event Type, Event Start Timestamp, Event End Timestamp, Play Duration Milliseconds,
 *    Media Duration In Milliseconds, Start Position In Milliseconds, End Reason Type, Media Type.
 *  - "Apple Music - Play History Daily Tracks.csv": one row per track per local day.
 *    Columns: Track Description ("Artist - Title"), Date Played (YYYYMMDD), Hours (hour(s) of
 *    day), Play Duration Milliseconds (total), Play Count, Skip Count, Media type.
 *  - "Apple Music - Recently Played Tracks.csv" (Track Description, Last Event End Timestamp) and
 *    "Apple Music - Track Play History.csv" (Track Name, Last Played Date): only used to learn
 *    "Artist - Title" pairs for resolving artists; they do not produce plays.
 *
 * Strategy (documented choice):
 *  1. Play Activity is the source of truth when present: it has real timestamps and skips.
 *     Pause/seek splits of one listen are joined back together.
 *  2. Rows without an artist get one from the "Artist - Title" descriptions of the other files,
 *     matched by title on the same local day first, then by title alone (most frequent artist),
 *     then by a loose title (no "(feat. X)", "- Remastered"...), then by Container Artist Name
 *     when the track was played from an album/artist page.
 *  3. Daily Tracks replaces Play Activity for a local day when Play Activity has no plays that day,
 *     or when more than 20% of that day's Play Activity plays still lack an artist. Daily rows are
 *     expanded into `Play Count` plays spread over the listed hours (or 10:00-22:00), with the
 *     row's milliseconds split evenly.
 *  4. Play Activity plays still without an artist are dropped with a warning.
 */
import type { Play } from '../types';
import { cellNumber, cellText, headerIndex, pickColumn, plural } from './text';
import { localDayId, parseTimestamp } from './time';
import type { DetectedFile } from './types';

export type AppleKind = 'play-activity' | 'daily-tracks' | 'recently-played' | 'track-history';

export interface AppleTable {
  fileName: string;
  kind: AppleKind;
  /** Rows including the header row. */
  rows: string[][];
}

const COL = {
  song: ['songname', 'contentname'],
  artist: ['artistname'],
  containerArtist: ['containerartistname'],
  containerType: ['containertype'],
  album: ['albumname'],
  start: ['eventstarttimestamp'],
  end: ['eventendtimestamp'],
  received: ['eventreceivedtimestamp', 'eventtimestamp'],
  played: ['playdurationmilliseconds'],
  length: ['mediadurationinmilliseconds'],
  position: ['startpositioninmilliseconds'],
  endReason: ['endreasontype'],
  eventType: ['eventtype'],
  mediaType: ['mediatype'],
  description: ['trackdescription'],
  datePlayed: ['dateplayed'],
  hours: ['hours'],
  playCount: ['playcount'],
  skipCount: ['skipcount'],
  lastEnd: ['lasteventendtimestamp'],
  trackName: ['trackname'],
  lastPlayed: ['lastplayeddate'],
} as const;

/** Identify an Apple Music CSV by its header. */
export function detectAppleKind(header: readonly unknown[]): AppleKind | null {
  const idx = headerIndex(header);
  const has = (keys: readonly string[]) => pickColumn(idx, keys) >= 0;
  if (has(COL.song) && (has(COL.start) || has(COL.end) || has(COL.received)) && (has(COL.played) || has(COL.endReason) || has(COL.eventType))) {
    return 'play-activity';
  }
  if (has(COL.description) && has(COL.datePlayed)) return 'daily-tracks';
  if (has(COL.description) && (has(COL.lastEnd) || idx.has('totalplays') || idx.has('containerdescription'))) return 'recently-played';
  if (has(COL.trackName) && has(COL.lastPlayed)) return 'track-history';
  return null;
}

/* ------------------------------------------------------------------------ */

const SKIP_REASONS = new Set(['TRACK_SKIPPED_FORWARDS', 'TRACK_SKIPPED_BACKWARDS']);
/** Events of the same song this close together are one listen split by a pause or a seek. */
const JOIN_GAP_MS = 30_000;
/** An event starting this far into the song continues a listen; earlier means it restarted. */
const RESTART_MS = 1_000;
/** Above this share of plays without artist on a day, Daily Tracks is used for that day. */
const UNRESOLVED_DAY_SHARE = 0.2;

interface AppleEvent {
  song: string;
  album: string;
  artist: string;
  containerArtist: string;
  start: number;
  end: number;
  played: number;
  length: number;
  position: number;
  endReason: string;
  file: string;
}

/** Title key for matching: case, Unicode forms, quotes, dashes and spacing don't count. */
export function titleKey(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‛`´]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

const TRAILING_BRACKETS = /(\s*[([][^)\]]*[)\]])+$/;

/** Looser key: "Song (feat. X)", "Song [Live]", "Song - 2011 Remaster" -> "song". */
export function looseKey(s: string): string {
  return titleKey(s)
    .replace(TRAILING_BRACKETS, '')
    .replace(/\s+-\s.*$/, '')
    .replace(TRAILING_BRACKETS, '')
    .replace(/\s+(feat|ft|featuring)\b.*$/, '')
    .trim();
}

const isPlaceholderArtist = (name: string) => /^(various artists?|various|apple music|unknown artist)$/i.test(name.trim());

/**
 * Split "Artist - Title". Either side may contain " - " ("Song - Remastered 2011"), so prefer the
 * cut whose title is a song known from Play Activity; otherwise cut at the first " - ".
 */
export function splitDescription(
  text: string,
  known: Set<string> = new Set(),
  knownLoose: Set<string> = new Set(),
): [artist: string, title: string] | null {
  const cuts = [...text.matchAll(/\s[-–—]\s/g)];
  if (cuts.length === 0) return null;
  const at = (m: RegExpMatchArray): [string, string] => {
    const i = m.index ?? 0;
    return [text.slice(0, i).trim(), text.slice(i + m[0].length).trim()];
  };
  for (const m of cuts) {
    const split = at(m);
    if (known.has(titleKey(split[1]))) return split;
  }
  for (const m of cuts) {
    const split = at(m);
    if (knownLoose.has(looseKey(split[1]))) return split;
  }
  const first = at(cuts[0]);
  return first[0] && first[1] ? first : null;
}

/* ------------------------------------------------------------------------ */

function readPlayActivity(table: AppleTable, counters: { video: number; noTime: number }): AppleEvent[] {
  const [header, ...rows] = table.rows;
  const idx = headerIndex(header);
  const c = Object.fromEntries(Object.entries(COL).map(([k, v]) => [k, pickColumn(idx, v)])) as Record<keyof typeof COL, number>;
  const events: AppleEvent[] = [];
  for (const row of rows) {
    const type = cellText(row, c.eventType).toUpperCase();
    // Older exports have no event type; newer ones also log PLAY_START, lyrics views, etc.
    if (type && type !== 'PLAY_END') continue;
    if (cellText(row, c.mediaType).toUpperCase() === 'VIDEO') {
      counters.video++;
      continue;
    }
    const song = cellText(row, c.song);
    if (!song) continue;
    let start = parseTimestamp(cellText(row, c.start), { zoneless: 'utc' });
    let end = parseTimestamp(cellText(row, c.end), { zoneless: 'utc' });
    let played = cellNumber(row, c.played);
    if (played === undefined || played < 0) played = start !== null && end !== null ? Math.max(0, end - start) : undefined;
    if (start === null && end !== null) start = end - (played ?? 0);
    if (start === null) start = parseTimestamp(cellText(row, c.received), { zoneless: 'utc' });
    if (start === null) {
      counters.noTime++;
      continue;
    }
    // A row with no listening at all (failed load, queue change) is not a play.
    if (played === 0) continue;
    if (end === null) end = start + (played ?? 0);
    const containerType = cellText(row, c.containerType).toUpperCase();
    const containerArtist = cellText(row, c.containerArtist);
    events.push({
      song,
      album: cellText(row, c.album),
      artist: cellText(row, c.artist),
      containerArtist:
        containerArtist && !isPlaceholderArtist(containerArtist) && (!containerType || containerType === 'ALBUM' || containerType === 'ARTIST')
          ? containerArtist
          : '',
      start,
      end,
      played: played ?? -1,
      length: cellNumber(row, c.length) ?? 0,
      position: cellNumber(row, c.position) ?? -1,
      endReason: cellText(row, c.endReason).toUpperCase(),
      file: table.fileName,
    });
  }
  return events;
}

/** Join events that a pause or seek split from one listen. Events must be sorted by start. */
function joinListens(sorted: AppleEvent[]): AppleEvent[] {
  const out: AppleEvent[] = [];
  for (const e of sorted) {
    const last = out[out.length - 1];
    const continues =
      last &&
      e.song === last.song &&
      e.album === last.album &&
      e.start - last.end <= JOIN_GAP_MS &&
      e.start >= last.start &&
      last.endReason !== 'NATURAL_END_OF_TRACK' &&
      !SKIP_REASONS.has(last.endReason) &&
      e.position >= RESTART_MS;
    if (continues) {
      out[out.length - 1] = {
        ...last,
        end: Math.max(last.end, e.end),
        played: last.played >= 0 && e.played >= 0 ? last.played + e.played : -1,
        length: Math.max(last.length, e.length),
        endReason: e.endReason,
        artist: last.artist || e.artist,
        containerArtist: last.containerArtist || e.containerArtist,
      };
    } else {
      out.push(e);
    }
  }
  return out;
}

interface Description {
  text: string;
  day: number | null;
}

function readDescriptions(table: AppleTable): Description[] {
  const [header, ...rows] = table.rows;
  const idx = headerIndex(header);
  const textCol = table.kind === 'track-history' ? pickColumn(idx, COL.trackName) : pickColumn(idx, COL.description);
  const dateCol = pickColumn(idx, COL.datePlayed);
  const timeCol = table.kind === 'track-history' ? pickColumn(idx, COL.lastPlayed) : pickColumn(idx, COL.lastEnd);
  const out: Description[] = [];
  for (const row of rows) {
    const text = cellText(row, textCol);
    if (!text) continue;
    let day: number | null = null;
    const date = cellText(row, dateCol);
    if (date) day = parseDayId(date);
    if (day === null && timeCol >= 0) {
      const t = parseTimestamp(cellText(row, timeCol), { zoneless: 'utc' });
      if (t !== null) day = localDayId(t);
    }
    out.push({ text, day });
  }
  return out;
}

/** "20240131" / "2024-01-31" -> 20240131. */
function parseDayId(raw: string): number | null {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(raw.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return y * 10_000 + mo * 100 + d;
}

class ArtistIndex {
  private byTitleDay = new Map<string, string>();
  private byTitle = new Map<string, Map<string, number>>();
  private byLoose = new Map<string, Map<string, number>>();

  add(artist: string, title: string, day: number | null) {
    if (!artist || isPlaceholderArtist(artist)) return;
    const t = titleKey(title);
    if (day !== null) this.byTitleDay.set(`${t}|${day}`, artist);
    bumpCount(this.byTitle, t, artist);
    bumpCount(this.byLoose, looseKey(title), artist);
  }

  resolve(song: string, day: number): string {
    const t = titleKey(song);
    return this.byTitleDay.get(`${t}|${day}`) ?? best(this.byTitle.get(t)) ?? best(this.byLoose.get(looseKey(song))) ?? '';
  }
}

function bumpCount(map: Map<string, Map<string, number>>, key: string, artist: string) {
  if (!key) return;
  let counts = map.get(key);
  if (!counts) map.set(key, (counts = new Map()));
  counts.set(artist, (counts.get(artist) ?? 0) + 1);
}

function best(counts: Map<string, number> | undefined): string | undefined {
  if (!counts) return undefined;
  let top: string | undefined;
  let n = 0;
  for (const [artist, c] of counts) {
    if (c > n) [top, n] = [artist, c];
  }
  return top;
}

/** Expand Daily Tracks rows into plays. Returns plays grouped by local day. */
function readDailyTracks(
  table: AppleTable,
  known: Set<string>,
  knownLoose: Set<string>,
  counters: { noArtist: number; video: number },
): Map<number, Play[]> {
  const [header, ...rows] = table.rows;
  const idx = headerIndex(header);
  const c = {
    description: pickColumn(idx, COL.description),
    date: pickColumn(idx, COL.datePlayed),
    hours: pickColumn(idx, COL.hours),
    played: pickColumn(idx, COL.played),
    count: pickColumn(idx, COL.playCount),
    skips: pickColumn(idx, COL.skipCount),
    media: pickColumn(idx, COL.mediaType),
  };
  const byDay = new Map<number, Play[]>();
  // Several rows can describe the same track on the same day (one per device/source):
  // nudge timestamps so expanded plays never look like duplicates of each other.
  const used = new Set<string>();
  for (const row of rows) {
    if (cellText(row, c.media).toUpperCase() === 'VIDEO') {
      counters.video++;
      continue;
    }
    const day = parseDayId(cellText(row, c.date));
    const text = cellText(row, c.description);
    if (day === null || !text) continue;
    const split = splitDescription(text, known, knownLoose);
    if (!split) {
      counters.noArtist++;
      continue;
    }
    const [artist, track] = split;
    const count = Math.max(1, Math.round(cellNumber(row, c.count) ?? 1));
    const skips = Math.min(count, Math.max(0, Math.round(cellNumber(row, c.skips) ?? 0)));
    const totalMs = cellNumber(row, c.played);
    const each = totalMs !== undefined && totalMs >= 0 ? Math.round(totalMs / count) : undefined;
    const hours = [...new Set((cellText(row, c.hours).match(/\d+/g) ?? []).map(Number).filter((h) => h >= 0 && h <= 23))].sort((a, b) => a - b);
    const y = Math.floor(day / 10_000);
    const mo = Math.floor(day / 100) % 100;
    const d = day % 100;
    const plays = byDay.get(day) ?? [];
    byDay.set(day, plays);
    for (let i = 0; i < count; i++) {
      let offset: number;
      if (hours.length > 0) {
        const hour = hours[i % hours.length];
        const inHour = Math.ceil((count - (i % hours.length)) / hours.length);
        const j = Math.floor(i / hours.length);
        offset = hour * 3_600_000 + Math.floor(((j + 0.5) * 3_600_000) / inHour);
      } else {
        offset = 10 * 3_600_000 + Math.floor(((i + 0.5) * 12 * 3_600_000) / count);
      }
      // Built from wall-clock parts so the listed hour stays right on DST-change days.
      const hh = Math.floor(offset / 3_600_000);
      const rest = offset - hh * 3_600_000;
      let playedAt = new Date(y, mo - 1, d, hh, 0, 0, rest).getTime();
      while (used.has(`${playedAt}|${text}`)) playedAt += 1000;
      used.add(`${playedAt}|${text}`);
      const play: Play = { track, artist, playedAt, source: 'apple-music' };
      if (each !== undefined) play.msPlayed = each;
      if (i < skips) play.skipped = true;
      plays.push(play);
    }
  }
  return byDay;
}

/* ------------------------------------------------------------------------ */

export interface AppleImport {
  plays: Play[];
  detected: DetectedFile[];
  warnings: string[];
}

export function importApple(tables: AppleTable[]): AppleImport {
  const warnings: string[] = [];
  const contributed = new Map<string, number>();
  const credit = (file: string, n = 1) => contributed.set(file, (contributed.get(file) ?? 0) + n);

  const paCounters = { video: 0, noTime: 0 };
  const rawEvents: AppleEvent[] = [];
  for (const t of tables) if (t.kind === 'play-activity') for (const e of readPlayActivity(t, paCounters)) rawEvents.push(e);
  // Same export picked twice (zip + loose csv): drop exact duplicates before joining.
  const seen = new Set<string>();
  const unique = rawEvents.filter((e) => {
    const key = `${e.start}|${e.end}|${e.song}|${e.album}|${e.played}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  unique.sort((a, b) => a.start - b.start);
  const listens = joinListens(unique);

  const known = new Set(listens.map((l) => titleKey(l.song)));
  const knownLoose = new Set(listens.map((l) => looseKey(l.song)));

  const index = new ArtistIndex();
  for (const t of tables) {
    if (t.kind === 'play-activity') continue;
    for (const desc of readDescriptions(t)) {
      const split = splitDescription(desc.text, known, knownLoose);
      if (split) index.add(split[0], split[1], desc.day);
    }
  }

  const dtCounters = { noArtist: 0, video: 0 };
  const daily = new Map<number, Play[]>();
  const dailyFile = new Map<number, string>();
  for (const t of tables) {
    if (t.kind !== 'daily-tracks') continue;
    for (const [day, plays] of readDailyTracks(t, known, knownLoose, dtCounters)) {
      if (daily.has(day)) continue; // duplicate copies of the same file
      daily.set(day, plays);
      dailyFile.set(day, t.fileName);
    }
  }

  // Resolve Play Activity artists and group per local day.
  interface Resolved {
    listen: AppleEvent;
    artist: string;
  }
  const paByDay = new Map<number, Resolved[]>();
  for (const listen of listens) {
    const day = localDayId(listen.start);
    const artist = listen.artist || index.resolve(listen.song, day) || listen.containerArtist;
    const list = paByDay.get(day) ?? [];
    list.push({ listen, artist });
    paByDay.set(day, list);
  }

  const plays: Play[] = [];
  let dailyDaysUsed = 0;
  let unresolved = 0;
  const days = new Set<number>([...paByDay.keys(), ...daily.keys()]);
  for (const day of days) {
    const pa = paByDay.get(day) ?? [];
    const dt = daily.get(day);
    const missing = pa.reduce((n, r) => n + (r.artist ? 0 : 1), 0);
    const useDaily = dt !== undefined && (pa.length === 0 || missing / pa.length > UNRESOLVED_DAY_SHARE);
    if (useDaily) {
      for (const p of dt) plays.push(p);
      credit(dailyFile.get(day) ?? '', dt.length);
      if (pa.length > 0) dailyDaysUsed++;
      continue;
    }
    for (const { listen, artist } of pa) {
      if (!artist) {
        unresolved++;
        continue;
      }
      const limit = listen.length > 0 ? listen.length : listen.end > listen.start ? listen.end - listen.start : Infinity;
      const play: Play = { track: listen.song, artist, playedAt: listen.start, source: 'apple-music' };
      if (listen.album) play.album = listen.album;
      if (listen.played >= 0) play.msPlayed = Math.round(Math.min(listen.played, limit));
      if (SKIP_REASONS.has(listen.endReason)) play.skipped = true;
      plays.push(play);
      credit(listen.file);
    }
  }

  const hasPA = tables.some((t) => t.kind === 'play-activity');
  const hasDT = tables.some((t) => t.kind === 'daily-tracks');
  if (unresolved > 0) {
    warnings.push(
      hasDT
        ? `Skipped ${plural(unresolved, 'Apple Music play')} without an artist name.`
        : `Skipped ${plural(unresolved, 'Apple Music play')} without an artist name. Upload the whole Apple export zip (it includes "Play History Daily Tracks") to recover them.`,
    );
  }
  if (dailyDaysUsed > 0) {
    warnings.push(`Apple Music: daily summaries were used for ${plural(dailyDaysUsed, 'day')} missing artist names; times on those days are approximate.`);
  }
  if (!hasPA && hasDT) {
    warnings.push('Apple Music: only daily summaries were found, so play times are approximate.');
  }
  if (!hasPA && !hasDT && tables.length > 0) {
    warnings.push('Apple Music: "Apple Music Play Activity.csv" was not found; it is the file that holds your plays.');
  }
  const videos = paCounters.video + dtCounters.video;
  if (videos > 0) warnings.push(`Left out ${plural(videos, 'Apple Music video play')}.`);
  if (dtCounters.noArtist > 0) warnings.push(`Skipped ${plural(dtCounters.noArtist, 'Apple Music daily row')} without "Artist - Title".`);

  const detected: DetectedFile[] = [];
  const listed = new Set<string>();
  for (const t of tables) {
    if (listed.has(t.fileName)) continue;
    listed.add(t.fileName);
    detected.push({ source: 'apple-music', fileName: t.fileName, plays: contributed.get(t.fileName) ?? 0 });
  }
  return { plays, detected, warnings };
}
