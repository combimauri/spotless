/**
 * Tolerant timestamp parsing shared by the importers. Everything returns epoch ms (UTC) or null.
 *
 * Zone handling: a value that names its zone (Z, +01:00, "UTC", "CET", "GMT-3"...) is exact.
 * A value without a zone is read as UTC or as local wall-clock time depending on `zoneless`,
 * which each importer chooses from what the source is documented to write.
 */

export type Zoneless = 'utc' | 'local';

export interface TimeOptions {
  /** How to read a timestamp without zone. Default 'local'. */
  zoneless?: Zoneless;
  /** For ambiguous numeric dates like 03/04/2024: true = day first (default), false = month first. */
  dayFirst?: boolean;
}

/** Earliest/latest plausible play (1995 .. 2100), to reject garbage numbers. */
const MIN_MS = Date.UTC(1995, 0, 1);
const MAX_MS = Date.UTC(2100, 0, 1);

const plausible = (ms: number): number | null => (Number.isFinite(ms) && ms >= MIN_MS && ms < MAX_MS ? ms : null);

/** Local calendar day as a sortable number (20240131). */
export function localDayId(ms: number): number {
  const d = new Date(ms);
  return d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function build(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
  frac: number,
  offsetMin: number | null,
  zoneless: Zoneless,
): number | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 24 || mi > 59 || s > 60) return null;
  if (d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return null;
  let ms: number;
  if (offsetMin !== null) ms = Date.UTC(y, mo - 1, d, h, mi, s, frac) - offsetMin * 60_000;
  else if (zoneless === 'utc') ms = Date.UTC(y, mo - 1, d, h, mi, s, frac);
  else ms = new Date(y, mo - 1, d, h, mi, s, frac).getTime();
  return plausible(ms);
}

/** Timezone abbreviations Takeout and other exports print, in minutes east of UTC. */
const ZONES: Record<string, number> = {
  Z: 0, UTC: 0, GMT: 0, UT: 0, WET: 0, WEZ: 0, WEST: 60, WESZ: 60, BST: 60, IST: 60,
  CET: 60, MEZ: 60, CEST: 120, MESZ: 120, EET: 120, OEZ: 120, EEST: 180, OESZ: 180, MSK: 180,
  EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420,
  AKST: -540, AKDT: -480, HST: -600, AST: -240, ADT: -180, NST: -210, NDT: -150,
  BRT: -180, BRST: -120, ART: -180, UYT: -180, CLT: -240, CLST: -180, BOT: -240, PYT: -240,
  PET: -300, COT: -300, ECT: -300, VET: -240, GFT: -180,
  JST: 540, KST: 540, HKT: 480, SGT: 480, AWST: 480, ACST: 570, ACDT: 630, AEST: 600, AEDT: 660,
  NZST: 720, NZDT: 780, WIB: 420, PHT: 480, PKT: 300,
};

/** Parse a zone token ("Z", "+0100", "-03:00", "GMT+1", "UTC-03:30", "CET"); undefined when not a zone. */
export function parseZone(token: string): number | undefined {
  const t = token.trim().replace(/[()]/g, '');
  if (!t) return undefined;
  const m = /^(?:GMT|UTC|UT)?\s*([+\-\u2212])\s*(\d{1,2})(?::?(\d{2}))?$/i.exec(t);
  if (m) {
    const sign = m[1] === '+' ? 1 : -1;
    return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
  }
  const upper = t.toUpperCase();
  return upper in ZONES ? ZONES[upper] : undefined;
}

const ISO_RE =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?)?\s*(Z|UTC|GMT|[+-]\d{2}(?::?\d{2})?|(?:UTC|GMT)[+-]\d{1,2}(?::?\d{2})?)?$/i;
const COMPACT_RE = /^(\d{4})(\d{2})(\d{2})(?:[T\s]?(\d{2}):?(\d{2})(?::?(\d{2}))?)?$/;
const NUMERIC_RE =
  /^(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})(?:[,\sT]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:[.,]\d+)?\s*([ap]\.?\s?m\.?)?)?\s*(.*)$/i;

const fracMs = (frac: string | undefined) => (frac ? Math.round(Number(`0.${frac}`) * 1000) : 0);

function to24(h: number, ampm: string | undefined): number {
  if (!ampm) return h;
  const pm = /^p/i.test(ampm);
  if (h === 12) return pm ? 12 : 0;
  return pm ? h + 12 : h;
}

/**
 * Month name (any of en/es/fr/de/it/pt/nl, abbreviated or full) to 1-12, or 0.
 * Input is lowercased and stripped of accents and dots.
 */
export function monthFromName(word: string): number {
  const w = word
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  if (w.length < 3) return 0;
  if (w.startsWith('juin')) return 6;
  if (w.startsWith('juil')) return 7;
  const p = w.slice(0, 3);
  const map: Record<string, number> = {
    jan: 1, ene: 1, gen: 1,
    feb: 2, fev: 2,
    mar: 3, mrt: 3,
    apr: 4, abr: 4, avr: 4,
    may: 5, mai: 5, mag: 5, mei: 5,
    jun: 6, giu: 6,
    jul: 7, lug: 7,
    aug: 8, ago: 8, aou: 8,
    sep: 9, set: 9,
    oct: 10, okt: 10, ott: 10, out: 10,
    nov: 11,
    dec: 12, dic: 12, dez: 12,
  };
  return map[p] ?? 0;
}

/**
 * Dates written with a month name, in any common order and language:
 * "Jan 5, 2023, 10:15:32 PM CET", "5 ene 2023, 22:15:32 CET", "5 de jan. de 2023 22:15:32 BRT",
 * "31 Jan 2021, 12:34", "5. Januar 2023, 22:15:32 MEZ".
 */
function parseWithMonthName(s: string, zoneless: Zoneless): number | null {
  const text = s.replace(/[\u00a0\u202f\u2009]/g, ' ');
  // Time (and an optional AM/PM marker, and an optional zone after it).
  const timeRe =
    /(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:[.,](\d+))?\s*((?:[ap]\.?\s?m\.?)(?=\s|$|,))?\s*([A-Za-z]{1,5}(?:[+\-\u2212]\d{1,2}(?::?\d{2})?)?|[+\-\u2212]\d{2}:?\d{2})?/i;
  const tm = timeRe.exec(text);
  let h = 0;
  let mi = 0;
  let sec = 0;
  let frac = 0;
  let offset: number | null = null;
  let datePart = text;
  if (tm) {
    h = to24(Number(tm[1]), tm[5]);
    mi = Number(tm[2]);
    sec = Number(tm[3] ?? 0);
    frac = fracMs(tm[4]);
    const zone = tm[6] ? parseZone(tm[6]) : undefined;
    if (zone !== undefined) offset = zone;
    datePart = text.slice(0, tm.index);
  }
  const words = datePart.split(/[\s,./-]+/).filter(Boolean);
  let month = 0;
  const nums: number[] = [];
  for (const w of words) {
    if (/^\d+$/.test(w)) nums.push(Number(w));
    else if (!month) month = monthFromName(w);
  }
  if (!month) return null;
  const yearIdx = nums.findIndex((n) => n >= 1000);
  if (yearIdx < 0) return null;
  const year = nums[yearIdx];
  const day = nums.find((n, i) => i !== yearIdx && n >= 1 && n <= 31);
  if (day === undefined) return null;
  return build(year, month, day, h, mi, sec, frac, offset, zoneless);
}

/**
 * Parse anything that looks like a timestamp: Date, epoch seconds/ms, ISO 8601 (with or without
 * zone, space or T), YYYYMMDD, DD/MM/YYYY (or MM/DD/YYYY), textual months, RFC 2822.
 */
export function parseTimestamp(value: unknown, opts: TimeOptions = {}): number | null {
  const zoneless = opts.zoneless ?? 'local';
  const dayFirst = opts.dayFirst ?? true;
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return plausible(Math.round(value.getTime() / 1000) * 1000);
  if (typeof value === 'number') return epochNumber(value);
  const s = String(value).trim();
  if (!s) return null;

  if (/^\d{9,13}(?:\.\d+)?$/.test(s)) return epochNumber(Number(s));

  let m = ISO_RE.exec(s);
  if (m) {
    const zone = m[8] ? parseZone(m[8]) : undefined;
    return build(
      Number(m[1]), Number(m[2]), Number(m[3]),
      Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0), fracMs(m[7]),
      zone ?? null, zoneless,
    );
  }

  m = COMPACT_RE.exec(s);
  if (m) {
    return build(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), Number(m[6] ?? 0), 0, null, zoneless);
  }

  m = NUMERIC_RE.exec(s);
  if (m) {
    const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])];
    let y: number;
    let mo: number;
    let d: number;
    if (m[1].length === 4) [y, mo, d] = [a, b, c];
    else {
      y = c < 100 ? 2000 + c : c;
      if (a > 12) [d, mo] = [a, b];
      else if (b > 12) [mo, d] = [a, b];
      else if (dayFirst) [d, mo] = [a, b];
      else [mo, d] = [a, b];
    }
    const zone = m[8] ? parseZone(m[8]) : undefined;
    if (m[8] && zone === undefined) {
      // Something unexpected after the date: fall through to the other parsers.
    } else {
      return build(y, mo, d, to24(Number(m[4] ?? 0), m[7]), Number(m[5] ?? 0), Number(m[6] ?? 0), 0, zone ?? null, zoneless);
    }
  }

  const named = parseWithMonthName(s, zoneless);
  if (named !== null) return named;

  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? null : plausible(parsed);
}

function epochNumber(n: number): number | null {
  if (!Number.isFinite(n)) return null;
  // Below 1e11 it is seconds (until year 5138), above it milliseconds.
  return plausible(Math.round(n < 1e11 ? n * 1000 : n));
}

/** Excel serial day number (1900 system) as local wall-clock time. */
export function excelSerialToMs(serial: number): number | null {
  if (!Number.isFinite(serial) || serial < 25_000 || serial > 80_000) return null;
  const whole = Math.floor(serial);
  const secs = Math.round((serial - whole) * 86_400);
  // Serial 25569 = 1970-01-01. Build from UTC components then reinterpret as local wall clock.
  const utc = new Date((whole - 25_569) * 86_400_000 + secs * 1000);
  return plausible(
    new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds()).getTime(),
  );
}
