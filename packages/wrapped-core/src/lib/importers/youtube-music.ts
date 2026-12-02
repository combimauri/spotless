/**
 * YouTube Music, from Google Takeout ("YouTube and YouTube Music" > history).
 *
 * watch-history.json (also "My Activity" JSON, same shape; file and folder names are localized):
 *   [{ "header": "YouTube Music", "title": "Watched <song>", "titleUrl": "https://music.youtube.com/watch?v=...",
 *      "subtitles": [{ "name": "<Artist> - Topic", "url": "..." }], "time": "2024-01-31T20:15:00.123Z",
 *      "products": ["YouTube"], "activityControls": [...] }, ...]
 *   Only entries with header "YouTube Music" (or a music.youtube.com URL) are plays. The title carries a
 *   localized verb ("Watched ", "Has visto ", "Vous avez regardé ", "... angesehen"), stripped below.
 *
 * watch-history.html (Takeout's default format): one "outer-cell" per entry with the header in
 *   <p class="mdl-typography--title">, then a "content-cell": verb, <a href=video>title</a><br>
 *   <a href=channel>channel</a><br>localized date. Parsed with plain string scanning (no DOMParser,
 *   so it works in Web Workers).
 */
import { cleanArtistName, cleanDisplay } from '../normalize';
import type { Play } from '../types';
import { plural } from './text';
import { parseTimestamp } from './time';
import type { ParsedFile } from './types';

/** Localized "Watched" prefixes seen in Takeout exports. */
export const WATCHED_PREFIXES = [
  'Watched ',
  'You watched ',
  'Has visto ',
  'Viste ',
  'Visto ',
  'Vous avez regardé ',
  'A regardé ',
  'Angesehen: ',
  'Hai guardato ',
  'Você assistiu a ',
  'Você assistiu ',
  'Assistiu a ',
  'Assistiu ',
  'Viu ',
  'Bekeken: ',
  'Je hebt gekeken naar ',
  'Obejrzano: ',
  'Obejrzałeś: ',
  'Просмотрено: ',
  'Вы посмотрели ',
  'Переглянуто: ',
  'İzlendi: ',
  'Đã xem ',
  'Menonton ',
  'Ditonton ',
  'Telah menonton ',
  'Har sett ',
  'Har tittat på ',
  'Katsottu: ',
  'Sledováno: ',
  'Megtekintve: ',
  'Vizionat: ',
  'Παρακολουθήσατε ',
  'تمت مشاهدة ',
  'צפית ב',
  '已观看 ',
  '观看了 ',
  '已觀看 ',
  'ดู ',
].sort((a, b) => b.length - a.length);

/** Localized suffixes for languages that put the verb last. */
export const WATCHED_SUFFIXES = [
  ' angesehen',
  ' izlendi',
  ' bekeken',
  ' を視聴しました',
  'を視聴しました',
  ' 을(를) 시청했습니다.',
  '을(를) 시청했습니다.',
  ' 시청함',
].sort((a, b) => b.length - a.length);

const spaces = (s: string) => s.replace(/[\u00a0\u202f\u2009]/g, ' ');

interface Affix {
  prefix?: string;
  suffix?: string;
}

/**
 * Find the verb affix used by this file: a known prefix/suffix that most titles share, otherwise
 * the longest common leading/trailing words of all titles (for locales not in the list).
 */
export function detectAffix(titles: string[]): Affix {
  const sample = titles.slice(0, 5000).map(spaces);
  if (sample.length === 0) return {};
  // The affix shared by most titles wins (a song may itself start with "Watched ..."); it must
  // cover more than half of them.
  let best: Affix = {};
  let bestCount = 0;
  for (const p of WATCHED_PREFIXES) {
    const n = sample.filter((t) => t.startsWith(p)).length;
    if (n > bestCount) [best, bestCount] = [{ prefix: p }, n];
  }
  for (const s of WATCHED_SUFFIXES) {
    const n = sample.filter((t) => t.endsWith(s)).length;
    if (n > bestCount) [best, bestCount] = [{ suffix: s }, n];
  }
  if (bestCount * 2 > sample.length) return best;
  // Unknown locale: learn from the data. Needs enough distinct titles to be meaningful.
  const distinct = [...new Set(sample)];
  if (distinct.length < 5) return {};
  let prefix = distinct.reduce((acc, t) => commonPrefix(acc, t));
  // Cut back to a word boundary and keep it short (a verb, not a song title).
  prefix = prefix.slice(0, Math.max(prefix.lastIndexOf(' '), prefix.lastIndexOf(':') + 1) + 1);
  if (prefix.trim().length < 2 || prefix.length > 30) prefix = '';
  let suffix = distinct.reduce((acc, t) => commonSuffix(acc, t));
  const firstSpace = suffix.indexOf(' ');
  suffix = firstSpace >= 0 ? suffix.slice(firstSpace) : '';
  if (suffix.trim().length < 2 || suffix.length > 30) suffix = '';
  return { prefix: prefix || undefined, suffix: suffix || undefined };
}

function commonPrefix(a: string, b: string): string {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return a.slice(0, i);
}

function commonSuffix(a: string, b: string): string {
  let i = 0;
  while (i < a.length && i < b.length && a[a.length - 1 - i] === b[b.length - 1 - i]) i++;
  return a.slice(a.length - i);
}

export function stripAffix(title: string, affix: Affix): string {
  let t = spaces(title);
  if (affix.prefix && t.startsWith(affix.prefix)) t = t.slice(affix.prefix.length);
  if (affix.suffix && t.endsWith(affix.suffix)) t = t.slice(0, t.length - affix.suffix.length);
  return cleanDisplay(t);
}

/* ------------------------------------------------------------------------ JSON */

interface TakeoutEntry {
  header?: unknown;
  title?: unknown;
  titleUrl?: unknown;
  subtitles?: { name?: unknown; url?: unknown }[];
  time?: unknown;
  details?: { name?: unknown }[];
  products?: unknown;
}

const isMusicUrl = (url: unknown) => typeof url === 'string' && /\/\/music\.youtube\.com\//i.test(url);
const isWatchUrl = (url: unknown) => typeof url === 'string' && /youtube\.com\/watch\?|youtu\.be\//i.test(url);
const isAd = (e: TakeoutEntry) => Array.isArray(e.details) && e.details.some((d) => /ads|anuncios|annonces|werbung|anúncios|annunci/i.test(String(d?.name ?? '')));

/** True when the parsed JSON looks like a Google Takeout activity list (watch history, My Activity). */
export function isTakeoutActivity(json: unknown): json is TakeoutEntry[] {
  if (!Array.isArray(json) || json.length === 0) return false;
  const sample = json.slice(0, 50);
  return sample.some(
    (e) => e !== null && typeof e === 'object' && 'header' in e && 'title' in e && 'time' in e && ('products' in e || 'titleUrl' in e || 'activityControls' in e),
  );
}

export function parseYouTubeJson(entries: TakeoutEntry[]): ParsedFile & { watchEntries: number } {
  const music = entries.filter(
    (e) => e && typeof e === 'object' && (e.header === 'YouTube Music' || isMusicUrl(e.titleUrl)) && !isAd(e),
  );
  const watchEntries = entries.filter((e) => e && isWatchUrl(e.titleUrl)).length;
  const withArtist = music.filter((e) => isWatchUrl(e.titleUrl) && Array.isArray(e.subtitles) && e.subtitles.length > 0 && e.subtitles[0]?.name);
  const affix = detectAffix(withArtist.map((e) => String(e.title ?? '')));
  const plays: Play[] = [];
  let removed = 0;
  let badTime = 0;
  for (const e of music) {
    // Searches, likes, etc. have no watch URL; removed videos have none either, or no channel.
    const sub = Array.isArray(e.subtitles) ? e.subtitles[0] : undefined;
    if (!isWatchUrl(e.titleUrl) || !sub?.name) {
      if (!e.titleUrl || isWatchUrl(e.titleUrl)) removed++;
      continue;
    }
    const playedAt = parseTimestamp(e.time, { zoneless: 'utc' });
    if (playedAt === null) {
      badTime++;
      continue;
    }
    const track = stripAffix(String(e.title ?? ''), affix);
    const artist = cleanArtistName(String(sub.name));
    if (!track || !artist) continue;
    plays.push({ track, artist, playedAt, source: 'youtube-music' });
  }
  const warnings: string[] = [];
  if (removed > 0) warnings.push(`Skipped ${plural(removed, 'YouTube Music entry', 'YouTube Music entries')} (removed or unavailable videos).`);
  if (badTime > 0) warnings.push(`Skipped ${plural(badTime, 'YouTube Music entry', 'YouTube Music entries')} (unreadable date).`);
  return { source: 'youtube-music', plays, warnings, watchEntries };
}

/* ------------------------------------------------------------------------ HTML */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

const stripTags = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** True when an HTML text looks like a Takeout activity page. */
export function isTakeoutHtml(text: string): boolean {
  return text.includes('outer-cell') && text.includes('content-cell');
}

export function parseYouTubeHtml(html: string): ParsedFile & { watchEntries: number } {
  const plays: Play[] = [];
  let removed = 0;
  let badTime = 0;
  let watchEntries = 0;
  const marker = 'class="outer-cell';
  let pos = html.indexOf(marker);
  while (pos >= 0) {
    const next = html.indexOf(marker, pos + marker.length);
    const cell = html.slice(pos, next < 0 ? html.length : next);
    pos = next;

    const headerMatch = /mdl-typography--title[^>]*>([\s\S]*?)<\/p>/i.exec(cell);
    const header = headerMatch ? stripTags(headerMatch[1]) : '';
    const contentStart = cell.indexOf('content-cell');
    if (contentStart < 0) continue;
    const bodyStart = cell.indexOf('>', contentStart) + 1;
    const bodyEnd = cell.indexOf('</div>', bodyStart);
    const body = cell.slice(bodyStart, bodyEnd < 0 ? cell.length : bodyEnd);

    const anchors = [...body.matchAll(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ href: decodeEntities(m[1]), text: stripTags(m[2]) }));
    const video = anchors[0];
    if (video && isWatchUrl(video.href)) watchEntries++;
    const isMusic = header === 'YouTube Music' || (video !== undefined && isMusicUrl(video.href));
    if (!isMusic) continue;
    if (!video || !isWatchUrl(video.href)) {
      // "Watched a video that has been removed" has no link; searches link elsewhere.
      if (!video) removed++;
      continue;
    }
    const channel = anchors[1];
    if (!channel?.text) {
      removed++;
      continue;
    }
    // The date is the last text line of the cell body.
    const lines = body
      .split(/<br\s*\/?>/i)
      .map(stripTags)
      .filter(Boolean);
    const when = lines[lines.length - 1] ?? '';
    const playedAt = parseTimestamp(when, { zoneless: 'local' });
    if (playedAt === null) {
      badTime++;
      continue;
    }
    const track = cleanDisplay(video.text);
    const artist = cleanArtistName(channel.text);
    if (!track || !artist) continue;
    plays.push({ track, artist, playedAt, source: 'youtube-music' });
  }
  const warnings: string[] = [];
  if (removed > 0) warnings.push(`Skipped ${plural(removed, 'YouTube Music entry', 'YouTube Music entries')} (removed or unavailable videos).`);
  if (badTime > 0) {
    warnings.push(`Skipped ${plural(badTime, 'YouTube Music entry', 'YouTube Music entries')} with an unreadable date. Exporting the history as JSON in Google Takeout avoids this.`);
  }
  return { source: 'youtube-music', plays, warnings, watchEntries };
}
