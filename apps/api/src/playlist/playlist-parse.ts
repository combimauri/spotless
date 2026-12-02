/**
 * Pure helpers to read public playlist pages (no I/O here, so they are unit-testable).
 *
 * Supported links:
 *   - YouTube Music / YouTube:  music.youtube.com/playlist?list=…, youtube.com/playlist?list=…
 *     (includes the yearly "Recap" playlists, ids starting with LR…)
 *   - Apple Music:              music.apple.com/{cc}/playlist/{slug}/pl.…  (includes "Replay {year}")
 *   - Deezer:                   deezer.com/{lang}/playlist/{id}  (and link.deezer.com short links)
 */

export type PlaylistProvider = 'youtube' | 'apple' | 'deezer';

export interface PlaylistRef {
  provider: PlaylistProvider;
  id: string;
  /** Canonical URL to fetch. */
  url: string;
}

/** One raw entry as it appears in the playlist, before matching against a catalog. */
export interface RawPlaylistItem {
  rank: number;
  /** Raw title as shown by the provider (YouTube: often "Artist - Song (Official Video)"). */
  rawTitle: string;
  /** Channel (YouTube) or artist credit (Apple/Deezer). */
  channel?: string;
  durationMs?: number;
  thumbnailUrl?: string;
  /** For Apple/Deezer the provider already gives clean fields. */
  clean?: { title: string; artist: string; album?: string };
}

export interface RawPlaylist {
  title: string;
  description?: string;
  items: RawPlaylistItem[];
}

/* ----------------------------------------------------------------------------
 * Link detection
 * ------------------------------------------------------------------------- */

export function parsePlaylistUrl(input: string): PlaylistRef | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^www\.|^m\./, '');

  if (host === 'music.youtube.com' || host === 'youtube.com' || host === 'youtu.be') {
    const list = url.searchParams.get('list');
    if (!list || !/^[A-Za-z0-9_-]{10,64}$/.test(list)) return null;
    return { provider: 'youtube', id: list, url: `https://www.youtube.com/playlist?list=${list}` };
  }

  if (host === 'music.apple.com') {
    const m = url.pathname.match(/^\/([a-z]{2})\/playlist\/(?:[^/]+\/)?(pl\.[A-Za-z0-9.-]+)/);
    if (!m) return null;
    return { provider: 'apple', id: m[2], url: `https://music.apple.com/${m[1]}/playlist/${m[2]}` };
  }

  if (host === 'deezer.com') {
    const m = url.pathname.match(/\/playlist\/(\d{1,20})/);
    if (!m) return null;
    return { provider: 'deezer', id: m[1], url: `https://api.deezer.com/playlist/${m[1]}` };
  }

  if (host === 'link.deezer.com' || host === 'deezer.page.link') {
    // short link: resolved by following the redirect in the service
    return { provider: 'deezer', id: '', url: url.toString() };
  }
  return null;
}

/** "2026 Recap", "Replay 2026", "Mi top 2025" -> 2026 / 2025. */
export function yearFromTitle(title: string, fallback: number): number {
  const m = title.match(/\b(20\d{2})\b/);
  const y = m ? Number(m[1]) : NaN;
  return Number.isFinite(y) && y >= 2005 && y <= fallback + 1 ? y : fallback;
}

/* ----------------------------------------------------------------------------
 * YouTube (ytInitialData embedded in the playlist page)
 * ------------------------------------------------------------------------- */

type Json = Record<string, unknown>;

const asObj = (v: unknown): Json | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined);

function textOf(v: unknown): string | undefined {
  const o = asObj(v);
  if (!o) return typeof v === 'string' ? v : undefined;
  if (typeof o['content'] === 'string') return o['content'];
  if (typeof o['simpleText'] === 'string') return o['simpleText'];
  if (Array.isArray(o['runs'])) return (o['runs'] as Json[]).map((r) => String(r['text'] ?? '')).join('');
  return undefined;
}

function findAll(root: unknown, predicate: (o: Json) => boolean, out: Json[] = [], depth = 0): Json[] {
  if (depth > 60) return out;
  if (Array.isArray(root)) {
    for (const v of root) findAll(v, predicate, out, depth + 1);
  } else {
    const o = asObj(root);
    if (!o) return out;
    if (predicate(o)) out.push(o);
    for (const v of Object.values(o)) findAll(v, predicate, out, depth + 1);
  }
  return out;
}

export function extractYtInitialData(html: string): unknown {
  const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/) ?? html.match(/ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** "3:05" / "1:02:03" -> ms */
export function clockToMs(v: string | undefined): number | undefined {
  if (!v || !/^\d{1,2}(:\d{2}){1,2}$/.test(v)) return undefined;
  return v.split(':').reduce((acc, p) => acc * 60 + Number(p), 0) * 1000;
}

export function parseYoutubePlaylist(data: unknown): RawPlaylist {
  const micro = findAll(data, (o) => 'microformatDataRenderer' in o)[0]?.['microformatDataRenderer'] as Json | undefined;
  const header =
    (findAll(data, (o) => 'playlistHeaderRenderer' in o)[0]?.['playlistHeaderRenderer'] as Json | undefined) ??
    (findAll(data, (o) => 'pageHeaderRenderer' in o)[0]?.['pageHeaderRenderer'] as Json | undefined);
  const title = String(micro?.['title'] ?? textOf(header?.['title']) ?? textOf(header?.['pageTitle']) ?? '');
  const description = (micro?.['description'] as string | undefined) ?? undefined;

  const items: RawPlaylistItem[] = [];

  // Current layout: lockupViewModel items
  for (const holder of findAll(data, (o) => 'lockupViewModel' in o)) {
    const lv = holder['lockupViewModel'] as Json;
    const meta = asObj(asObj(lv['metadata'])?.['lockupMetadataViewModel']);
    const rawTitle = textOf(meta?.['title']);
    if (!rawTitle) continue;
    const parts = findAll(meta?.['metadata'], (o) => 'metadataParts' in o)
      .flatMap((r) => (r['metadataParts'] as Json[]) ?? [])
      .map((p) => textOf(p['text']))
      .filter((s): s is string => !!s);
    const serialized = JSON.stringify(lv);
    const index = Number(serialized.match(/[?&]index=(\d+)/)?.[1] ?? NaN);
    const badge = serialized.match(/"thumbnailBadgeViewModel":\{"text":"([\d:]+)"/)?.[1];
    const thumb = serialized.match(/"url":"(https:\/\/i\.ytimg\.com\/vi\/[^"?]+)/)?.[1];
    items.push({
      rank: Number.isFinite(index) ? index : items.length + 1,
      rawTitle,
      channel: parts[0]?.replace(/\.$/, ''),
      durationMs: clockToMs(badge),
      thumbnailUrl: thumb,
    });
  }

  // Legacy layout: playlistVideoRenderer items
  if (!items.length) {
    for (const holder of findAll(data, (o) => 'playlistVideoRenderer' in o)) {
      const r = holder['playlistVideoRenderer'] as Json;
      const rawTitle = textOf(r['title']);
      if (!rawTitle) continue;
      const index = Number(textOf(r['index']) ?? NaN);
      const lengthSeconds = Number(r['lengthSeconds'] ?? NaN);
      items.push({
        rank: Number.isFinite(index) ? index : items.length + 1,
        rawTitle,
        channel: textOf(r['shortBylineText']),
        durationMs: Number.isFinite(lengthSeconds) ? lengthSeconds * 1000 : undefined,
        thumbnailUrl: typeof r['videoId'] === 'string' ? `https://i.ytimg.com/vi/${r['videoId']}/hqdefault.jpg` : undefined,
      });
    }
  }

  items.sort((a, b) => a.rank - b.rank);
  return { title, description, items: items.map((it, i) => ({ ...it, rank: i + 1 })) };
}

/* ----------------------------------------------------------------------------
 * Apple Music (serialized-server-data JSON in the playlist page)
 * ------------------------------------------------------------------------- */

export function parseApplePlaylist(html: string): RawPlaylist {
  const m = html.match(/<script type="application\/json" id="serialized-server-data">([\s\S]*?)<\/script>/);
  if (!m) return { title: '', items: [] };
  let data: unknown;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return { title: '', items: [] };
  }
  const tracks = findAll(
    data,
    (o) => typeof o['title'] === 'string' && typeof o['artistName'] === 'string' && String(o['id'] ?? '').startsWith('track-lockup'),
  );
  const header = findAll(data, (o) => typeof o['title'] === 'string' && 'description' in o && !('artistName' in o))[0];
  const ogTitle = html.match(/<meta property="og:title" content="([^"]*)"/)?.[1];
  const title = decodeEntities(String(header?.['title'] ?? ogTitle ?? ''));

  const seen = new Set<string>();
  const items: RawPlaylistItem[] = [];
  for (const t of tracks) {
    const id = String(t['id']);
    if (seen.has(id)) continue;
    seen.add(id);
    const art = asObj(asObj(t['artwork'])?.['dictionary']);
    const template = typeof art?.['url'] === 'string' ? (art['url'] as string) : undefined;
    const album = findAll(t['tertiaryLinks'], (o) => typeof o['title'] === 'string')[0]?.['title'] as string | undefined;
    items.push({
      rank: items.length + 1,
      rawTitle: String(t['title']),
      channel: String(t['artistName']),
      durationMs: typeof t['duration'] === 'number' ? (t['duration'] as number) : undefined,
      thumbnailUrl: template?.replace('{w}x{h}', '600x600').replace('{f}', 'jpg'),
      clean: { title: String(t['title']), artist: String(t['artistName']), album },
    });
  }
  return { title, items };
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/* ----------------------------------------------------------------------------
 * Title heuristics for YouTube videos
 * ------------------------------------------------------------------------- */

const NOISE =
  /\s*[([](?:[^)\]]*?\b(?:official|oficial|video|v[ií]deo|audio|visualizer|lyrics?|letra|4k|hd|hq|remaster(?:ed)?|explicit|clean|mv|m\/v|film restored|live performance|performance|en vivo|live)\b[^)\]]*)[)\]]/gi;
const TRAILING_NOISE = /\s*[-–—|]\s*(?:official|oficial)\b.*$/i;

/** Channels that are labels/aggregators rather than the artist. */
const LABEL_CHANNEL =
  /\b(records?|recordings|music group|entertainment|ramen|mtv|vevo|theatre|theater|studios?|label|productions?|tv|channel|official channel)\b/i;

export function cleanChannel(channel: string | undefined): string {
  return (channel ?? '')
    .replace(/\s*-\s*topic\s*$/i, '')
    .replace(/vevo$/i, '')
    .replace(/\s*(official|oficial)$/i, '')
    .replace(/\s*\|.*$/, '')
    .replace(/\.$/, '')
    .trim();
}

export function stripNoise(title: string): string {
  let t = title;
  for (let i = 0; i < 3; i++) t = t.replace(NOISE, ' ');
  return t.replace(TRAILING_NOISE, '').replace(/\s{2,}/g, ' ').trim();
}

export interface Guess {
  title: string;
  artist: string;
  /** False when we only have the channel and it looks like a label/aggregator. */
  confident: boolean;
  /** Free-text query for a catalog search fallback. */
  query: string;
}

/** Best guess of artist + song for a YouTube video title. */
export function guessArtistTitle(rawTitle: string, channel?: string): Guess {
  const ch = cleanChannel(channel);
  const chIsLabel = !ch || LABEL_CHANNEL.test(channel ?? '');
  const text = stripNoise(rawTitle);

  // "Artist - Song", "Artist – Song", "Artist — Song", "Artist: Song"
  const dash = text.match(/^(.+?)\s+[-–—]\s+(.+)$/) ?? text.match(/^([^:]{2,40}):\s+(.+)$/);
  if (dash) {
    const artist = dash[1].trim();
    let title = dash[2].trim();
    // "The Beatles - The Beatles - Hey Jude"
    const again = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (again && again[1].toLowerCase() === artist.toLowerCase()) title = again[2].trim();
    title = title.replace(/^["“](.+)["”]$/, '$1');
    return { title, artist, confident: true, query: `${artist} ${title}` };
  }

  // "Song by Artist"
  const by = text.match(/^(.+?)\s+by\s+(.+)$/i);
  if (by && chIsLabel) {
    return { title: by[1].trim(), artist: by[2].trim(), confident: true, query: `${by[2]} ${by[1]}` };
  }

  // 'Artist ft. X Perform "Song"' style
  const quoted = text.match(/["“]([^"”]+)["”]/);
  if (quoted && chIsLabel) {
    const before = text.slice(0, text.indexOf(quoted[0])).replace(/\b(perform|performs|sings?|live)\b.*$/i, '').trim();
    const artist = before.split(/\s+(?:ft\.?|feat\.?|featuring)\s+/i)[0].trim();
    return { title: quoted[1].trim(), artist: artist || ch, confident: !!artist, query: `${artist} ${quoted[1]}` };
  }

  return { title: text, artist: ch, confident: !chIsLabel, query: chIsLabel ? text : `${ch} ${text}` };
}
