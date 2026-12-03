import { albumKey, artistKey, cleanArtistName, primaryArtist, trackKey } from './normalize';
import type {
  ArtistCard,
  ArtistMeta,
  BuildOptions,
  ListeningPlaceId,
  ManualInput,
  MetadataRequest,
  MetadataResponse,
  MinutesTier,
  PlayAggregates,
  RankedAlbum,
  RankedArtist,
  RankedGenre,
  RankedInput,
  RankedTrack,
  SoundStatusId,
  TimeMachineYear,
  TrackAggregate,
  TrackMeta,
  WrappedData,
} from './types';

export const FALLBACK_TRACK_MS = 205_000;
const TOP_N = 20;

/* ----------------------------------------------------------------------------
 * Small helpers
 * ------------------------------------------------------------------------- */

const median = (values: number[]) => {
  if (values.length === 0) return undefined;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

const peakIndex = (months: number[]) => months.reduce((best, v, i, arr) => (v > arr[best] ? i : best), 0);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function minutesTier(minutes: number): MinutesTier {
  if (minutes < 300) return 0;
  if (minutes < 1_000) return 1;
  if (minutes < 5_000) return 2;
  if (minutes < 20_000) return 3;
  if (minutes < 80_000) return 4;
  return 5;
}

/** Estimated listened ms per track key, using known ms + duration * unknown plays. */
function estimateTrackMs(tracks: TrackAggregate[], meta: Record<string, TrackMeta>): { perTrack: Map<string, number>; fallback: number } {
  const durations = Object.values(meta)
    .map((m) => m.durationMs)
    .filter((d): d is number => typeof d === 'number' && d > 20_000 && d < 1_200_000);
  const fallback = median(durations) ?? FALLBACK_TRACK_MS;
  const perTrack = new Map<string, number>();
  for (const t of tracks) {
    const duration = meta[t.key]?.durationMs ?? fallback;
    perTrack.set(t.key, t.msPlayed + t.playsWithoutDuration * duration);
  }
  return { perTrack, fallback };
}

const toMinutes = (ms: number) => Math.round(ms / 60_000);

/* ----------------------------------------------------------------------------
 * Genres
 * ------------------------------------------------------------------------- */

const GENRE_WEIGHTS = [1, 0.6, 0.4, 0.3, 0.2, 0.15];

export function rankGenres(
  artists: { key: string; plays: number; topTrackKey?: string }[],
  artistMeta: Record<string, ArtistMeta>,
): { ranked: RankedGenre[]; distinct: number } {
  const scores = new Map<string, { score: number; sample?: string; sampleWeight: number }>();
  for (const a of artists) {
    const genres = artistMeta[a.key]?.genres ?? [];
    genres.slice(0, GENRE_WEIGHTS.length).forEach((g, i) => {
      const name = titleCaseGenre(g);
      const weight = a.plays * GENRE_WEIGHTS[i];
      const cur = scores.get(name) ?? { score: 0, sampleWeight: 0 };
      cur.score += weight;
      if (weight > cur.sampleWeight && a.topTrackKey) {
        cur.sample = a.topTrackKey;
        cur.sampleWeight = weight;
      }
      scores.set(name, cur);
    });
  }
  const total = [...scores.values()].reduce((s, v) => s + v.score, 0) || 1;
  const ranked = [...scores.entries()]
    .sort((x, y) => y[1].score - x[1].score)
    .slice(0, TOP_N)
    .map(([name, v], i) => ({ rank: i + 1, name, share: v.score / total, sampleTrackKey: v.sample }));
  return { ranked, distinct: scores.size };
}

export function titleCaseGenre(g: string): string {
  const small = new Set(['and', 'n', 'y', 'de', 'la', 'el', 'of']);
  return g
    .trim()
    .split(/\s+/)
    .map((w, i) => {
      const lw = w.toLowerCase();
      if (i > 0 && small.has(lw)) return lw;
      if (/^(r&b|rnb|edm|uk|us|k|j|lo-fi|lofi|dnb|idm)$/i.test(w)) return w.toUpperCase().replace('LOFI', 'Lo-Fi');
      return lw.charAt(0).toUpperCase() + lw.slice(1);
    })
    .join(' ')
    .replace(/-([a-z])/g, (_, c: string) => '-' + c.toUpperCase());
}

/* ----------------------------------------------------------------------------
 * Listening age (our own model, inspired by the "reminiscence bump")
 *
 * We compare the release-era distribution of the user's top tracks with a
 * baseline where recent music dominates (half-life ~4 years). The 5-year
 * window the user over-indexes on the most becomes their "era"; the
 * listening age is the age someone would be today if that era was their 17.
 * ------------------------------------------------------------------------- */

export function listeningAge(
  year: number,
  tracks: { key: string; plays: number }[],
  meta: Record<string, TrackMeta>,
): { age: number; eraStart: number; eraEnd: number } | undefined {
  const windows = new Map<number, { plays: number; tracks: number }>();
  let total = 0;
  for (const t of tracks) {
    const ry = meta[t.key]?.releaseYear;
    if (!ry || ry < 1940 || ry > year) continue;
    const start = Math.floor(ry / 5) * 5;
    const w = windows.get(start) ?? { plays: 0, tracks: 0 };
    w.plays += t.plays;
    w.tracks += 1;
    windows.set(start, w);
    total += t.plays;
  }
  if (total === 0) return undefined;

  const baseline = (start: number) => {
    const mid = start + 2;
    const age = Math.max(0, year - mid);
    return Math.pow(0.5, age / 4) + 0.02; // never zero
  };
  const baselineTotal = [...windows.keys()].reduce((s, k) => s + baseline(k), 0);

  let best: { start: number; score: number } | undefined;
  for (const [start, w] of windows) {
    if (w.tracks < 5 && windows.size > 1) continue;
    const share = w.plays / total;
    if (share < 0.08) continue;
    const score = share / (baseline(start) / baselineTotal);
    // prefer bigger shares when scores are close: blend
    const blended = score * 0.7 + share * 10 * 0.3;
    if (!best || blended > best.score) best = { start, score: blended };
  }
  if (!best) {
    // fall back to the most played window
    const [start] = [...windows.entries()].sort((a, b) => b[1].plays - a[1].plays)[0];
    best = { start, score: 0 };
  }
  const eraMid = best.start + 2;
  const age = clamp(year - eraMid + 17, 13, 99);
  return { age, eraStart: best.start, eraEnd: best.start + 4 };
}

/* ----------------------------------------------------------------------------
 * Relationship status with music
 * ------------------------------------------------------------------------- */

export function soundStatus(
  agg: PlayAggregates,
  genres: RankedGenre[],
  distinctGenres: number,
  meta: Record<string, TrackMeta>,
): WrappedData['soundStatus'] {
  const total = agg.totalPlays || 1;
  const [a1, a2] = agg.artists;
  const s1 = a1 ? a1.plays / total : 0;
  const s2 = a2 ? a2.plays / total : 0;
  const skipRate = agg.tracks.reduce((s, t) => s + t.skips, 0) / total;

  const languages = new Set(
    agg.tracks
      .slice(0, 150)
      .map((t) => meta[t.key]?.language)
      .filter((l): l is string => !!l),
  );

  const pick = (id: SoundStatusId, stat: WrappedData['soundStatus']['stat']) => ({ id, stat });

  if (languages.size >= 5) return pick('long-distance', { kind: 'languages', value: languages.size });
  if (a1 && s1 >= 0.15 && s2 < s1 * 0.6 && skipRate < 0.2) {
    const pct = Math.round((a1.days / Math.max(1, agg.activeDays)) * 100);
    return pick('married', { kind: 'top-artist-days', value: pct, artist: a1.name });
  }
  if (a1 && a2 && s2 >= 0.07 && s2 >= s1 * 0.7) {
    return pick('love-triangle', { kind: 'top-two-share', value: Math.round((s1 + s2) * 100), artist: `${a1.name} & ${a2.name}` });
  }
  const discoveryRatio = agg.artists.length ? agg.discoveredArtists / agg.artists.length : 0;
  if (agg.artists.length >= 150 && s1 < 0.06 && discoveryRatio > 0.45) {
    return pick('single', { kind: 'new-artists', value: agg.discoveredArtists });
  }
  const topGenreShare = genres[0]?.share ?? 1;
  if (distinctGenres >= 25 && topGenreShare < 0.18) {
    return pick('open-relationship', { kind: 'genres', value: distinctGenres });
  }
  if (a1 && s1 >= 0.1) {
    const pct = Math.round((a1.days / Math.max(1, agg.activeDays)) * 100);
    return pick('married', { kind: 'top-artist-days', value: pct, artist: a1.name });
  }
  // month-to-month volatility of the top genre/artist mix -> "complicated"
  const monthsTop = agg.artists.slice(0, 10).map((a) => peakIndex(a.months));
  const distinctPeaks = new Set(monthsTop).size;
  if (distinctPeaks >= 6) return pick('its-complicated', { kind: 'mood-swings', value: distinctPeaks });
  return pick('single', { kind: 'new-artists', value: agg.discoveredArtists });
}

/* ----------------------------------------------------------------------------
 * Listening place (our own 12 scenes)
 * ------------------------------------------------------------------------- */

const PLACE_GENRES: Record<ListeningPlaceId, RegExp> = {
  'night-taxi': /(hip.?hop|rap|trap|r&b|rnb|drill|phonk|synthwave)/i,
  'rooftop-sunset': /(pop|house|disco|nu.?disco|funk|afro|amapiano|city pop)/i,
  'basement-show': /(punk|metal|hardcore|emo|grunge|garage|post.?punk|noise|rock)/i,
  'beach-bonfire': /(folk|acoustic|reggae|surf|bossa|singer.?songwriter|ska)/i,
  'long-haul-flight': /(ambient|soundtrack|score|post.?rock|neo.?classical|cinematic|new age)/i,
  'midnight-vinyl': /(indie|bedroom|lo.?fi|shoegaze|dream pop|alternative|slowcore)/i,
  'kitchen-dance': /(reggaeton|latin|salsa|cumbia|bachata|merengue|dembow|k.?pop|dance pop|urbano)/i,
  'gym-6am': /(edm|electro|hardstyle|dubstep|drum and bass|dnb|workout|trap latino)/i,
  'rainy-cabin': /(jazz|blues|soul|chill|downtempo|piano|lounge|neo.?soul)/i,
  'festival-front-row': /(techno|trance|electronic|electronica|big room|dance|rave|psytrance)/i,
  'library-corner': /(classical|baroque|opera|chamber|orchestral|instrumental|minimal)/i,
  'road-trip': /(country|americana|classic rock|soft rock|southern|heartland|bluegrass|rock en espanol|rock en español)/i,
};

/** Places that were renamed; Wrapped saved with the old id show the new place. */
const LEGACY_PLACE_IDS: Record<string, ListeningPlaceId> = {
  'laundromat-3am': 'midnight-vinyl',
};

/** Current id for a stored place id (handles renamed places). */
export function normalizePlaceId(id: string | undefined): ListeningPlaceId | undefined {
  if (!id) return undefined;
  return LEGACY_PLACE_IDS[id] ?? (id as ListeningPlaceId);
}

/** Listening place from genres only (playlist mode has no time-of-day data). */
export function listeningPlaceFromGenres(genres: RankedGenre[]): WrappedData['listeningPlace'] {
  const scores = new Map<ListeningPlaceId, number>();
  genres.slice(0, 8).forEach((g, i) => {
    for (const [id, re] of Object.entries(PLACE_GENRES) as [ListeningPlaceId, RegExp][]) {
      if (re.test(g.name)) scores.set(id, (scores.get(id) ?? 0) + (g.share || 1 / (i + 2)) * 10);
    }
  });
  const best = [...scores.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!best) return undefined;
  return { id: best[0], descriptors: genres.slice(0, 2).map((g) => g.name) };
}

export function listeningPlace(agg: PlayAggregates, genres: RankedGenre[]): WrappedData['listeningPlace'] {
  if (agg.totalPlays < 50) return undefined;
  const total = agg.totalPlays;
  const share = (from: number, to: number) => {
    let s = 0;
    for (let h = from; h !== to; h = (h + 1) % 24) s += agg.hours[h];
    return s / total;
  };
  const night = share(22, 4);
  const lateNight = share(0, 5);
  const morning = share(5, 9);
  const weekend = (agg.weekdays[0] + agg.weekdays[6] + agg.weekdays[5] * 0.5) / total;

  const scores = new Map<ListeningPlaceId, number>();
  const add = (id: ListeningPlaceId, v: number) => scores.set(id, (scores.get(id) ?? 0) + v);
  genres.slice(0, 8).forEach((g) => {
    for (const [id, re] of Object.entries(PLACE_GENRES) as [ListeningPlaceId, RegExp][]) {
      if (re.test(g.name)) add(id, g.share * 10);
    }
  });
  add('midnight-vinyl', lateNight * 6);
  add('night-taxi', night * 4);
  add('gym-6am', morning * 6);
  add('rooftop-sunset', weekend * 2);
  add('road-trip', weekend * 1.5);

  const best = [...scores.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 0.5) return undefined;

  const descriptors: string[] = [];
  if (lateNight > 0.12) descriptors.push('late-night');
  else if (night > 0.2) descriptors.push('night');
  if (morning > 0.15) descriptors.push('early-morning');
  if (weekend > 0.38) descriptors.push('weekend');
  descriptors.push(...genres.slice(0, 2).map((g) => g.name));
  return { id: best[0], descriptors: descriptors.slice(0, 3) };
}

/* ----------------------------------------------------------------------------
 * Artist trading cards
 * ------------------------------------------------------------------------- */

export function listeningPower(plays: number, days: number, share: number, maxPlays: number): number {
  const volume = Math.log10(plays + 1) / Math.log10(Math.max(maxPlays, 10) + 1);
  const loyalty = Math.min(1, days / 200);
  const focus = Math.min(1, share * 5);
  return clamp(Math.round(volume * 550 + loyalty * 300 + focus * 150), 1, 1000);
}

/* ----------------------------------------------------------------------------
 * Main build
 * ------------------------------------------------------------------------- */

export function buildWrapped(agg: PlayAggregates, meta: MetadataResponse, options: BuildOptions = {}): WrappedData {
  const trackMeta = meta.tracks;
  const artistMeta = meta.artists;
  const { perTrack } = estimateTrackMs(agg.tracks, trackMeta);
  const totalMs = agg.knownMs + agg.tracks.reduce((s, t) => s + (perTrack.get(t.key) ?? 0) - t.msPlayed, 0);
  const minutes = toMinutes(totalMs);

  const artistMs = new Map<string, number>();
  const albumMs = new Map<string, number>();
  for (const t of agg.tracks) {
    const ms = perTrack.get(t.key) ?? 0;
    artistMs.set(t.artistKey, (artistMs.get(t.artistKey) ?? 0) + ms);
    if (t.album) {
      const k = albumKey(t.artist, t.album);
      albumMs.set(k, (albumMs.get(k) ?? 0) + ms);
    }
  }
  const trackByKey = new Map(agg.tracks.map((t) => [t.key, t]));

  const topTracks: RankedTrack[] = agg.tracks.slice(0, TOP_N).map((t, i) => {
    const m = trackMeta[t.key];
    return {
      rank: i + 1,
      key: t.key,
      title: t.title,
      artist: t.artist,
      album: t.album ?? m?.album,
      artworkUrl: m?.artworkUrl,
      previewUrl: m?.previewUrl,
      plays: t.plays,
      minutes: toMinutes(perTrack.get(t.key) ?? 0),
      months: t.months,
      peakMonth: peakIndex(t.months),
      firstPlayedAt: t.firstPlayedAt,
    };
  });

  const total = agg.totalPlays || 1;
  const topArtists: RankedArtist[] = agg.artists.slice(0, TOP_N).map((a, i) => ({
    rank: i + 1,
    key: a.key,
    name: a.name,
    imageUrl: artistMeta[a.key]?.imageUrl,
    genres: (artistMeta[a.key]?.genres ?? []).map(titleCaseGenre),
    plays: a.plays,
    minutes: toMinutes(artistMs.get(a.key) ?? 0),
    months: a.months,
    peakMonth: peakIndex(a.months),
    share: a.plays / total,
  }));

  // Albums: avoid singles dominating -> need at least 3 distinct tracks (or fall back)
  const albumPool = agg.albums.filter((al) => al.distinctTracks >= 3);
  const albumsSource = albumPool.length >= 5 ? albumPool : agg.albums;
  const topAlbums: RankedAlbum[] = albumsSource.slice(0, TOP_N).map((al, i) => {
    const rep = agg.tracks.find((t) => t.artistKey === al.artistKey && t.album === al.title);
    return {
      rank: i + 1,
      key: al.key,
      title: al.title,
      artist: al.artist,
      artworkUrl: rep ? trackMeta[rep.key]?.artworkUrl : undefined,
      plays: al.plays,
      minutes: toMinutes(albumMs.get(al.key) ?? 0),
      months: al.months,
      peakMonth: peakIndex(al.months),
    };
  });

  const { ranked: topGenres, distinct: distinctGenres } = rankGenres(agg.artists.slice(0, 60), artistMeta);

  const firstTrackAgg = agg.firstPlay ? trackByKey.get(agg.firstPlay.trackKey) : undefined;
  const firstTrack =
    firstTrackAgg && agg.firstPlay
      ? {
          rank: 0,
          key: firstTrackAgg.key,
          title: firstTrackAgg.title,
          artist: firstTrackAgg.artist,
          album: firstTrackAgg.album,
          artworkUrl: trackMeta[firstTrackAgg.key]?.artworkUrl,
          previewUrl: trackMeta[firstTrackAgg.key]?.previewUrl,
          plays: firstTrackAgg.plays,
          minutes: toMinutes(perTrack.get(firstTrackAgg.key) ?? 0),
          months: firstTrackAgg.months,
          peakMonth: peakIndex(firstTrackAgg.months),
          firstPlayedAt: firstTrackAgg.firstPlayedAt,
          playedAt: agg.firstPlay.playedAt,
        }
      : undefined;

  const maxPlays = agg.artists[0]?.plays ?? 1;
  const artistCards: ArtistCard[] = agg.artists.slice(0, 5).map((a, i) => {
    const top = trackByKey.get(a.topTrackKey);
    const tm = top ? trackMeta[top.key] : undefined;
    return {
      rank: i + 1,
      artistKey: a.key,
      name: a.name,
      imageUrl: artistMeta[a.key]?.imageUrl,
      firstPlayedAt: a.firstPlayedAt,
      topTrack: { title: top?.title ?? '', previewUrl: tm?.previewUrl, artworkUrl: tm?.artworkUrl },
      distinctTracks: a.distinctTracks,
      days: a.days,
      minutes: toMinutes(artistMs.get(a.key) ?? 0),
      power: listeningPower(a.plays, a.days, a.plays / total, maxPlays),
    };
  });

  const age = listeningAge(agg.year, agg.tracks.slice(0, 150), trackMeta);
  const previousAgg = options.previousYears?.find((p) => p.year === agg.year - 1);
  const previousAge = previousAgg ? listeningAge(previousAgg.year, previousAgg.tracks.slice(0, 150), trackMeta) : undefined;

  const timeMachine: TimeMachineYear[] = (options.previousYears ?? [])
    .filter((p) => p.totalPlays >= 50)
    .sort((a, b) => a.year - b.year)
    .map((p) => {
      const { perTrack: pt } = estimateTrackMs(p.tracks, trackMeta);
      const ms = p.knownMs + p.tracks.reduce((s, t) => s + (pt.get(t.key) ?? 0) - t.msPlayed, 0);
      const ta = p.artists[0];
      const tt = p.tracks[0];
      return {
        year: p.year,
        minutes: toMinutes(ms),
        topArtist: ta ? { name: ta.name, imageUrl: artistMeta[ta.key]?.imageUrl } : undefined,
        topTrack: tt ? { title: tt.title, artist: tt.artist, artworkUrl: trackMeta[tt.key]?.artworkUrl } : undefined,
      };
    });

  return {
    schemaVersion: 1,
    year: agg.year,
    displayName: options.displayName,
    generatedAt: new Date().toISOString(),
    sources: agg.sources,
    dataKind: 'measured',
    minutesListened: minutes,
    minutesTier: minutesTier(minutes),
    totals: {
      plays: agg.totalPlays,
      tracks: agg.tracks.length,
      artists: agg.artists.length,
      albums: agg.albums.length,
      genres: distinctGenres,
      activeDays: agg.activeDays,
    },
    firstTrack,
    topTracks,
    topArtists,
    topAlbums,
    topGenres,
    listeningAge: age ? { ...age, previousAge: previousAge?.age } : undefined,
    soundStatus: soundStatus(agg, topGenres, distinctGenres, trackMeta),
    listeningPlace: listeningPlace(agg, topGenres),
    artistCards,
    timeMachine,
  };
}

/* ----------------------------------------------------------------------------
 * Manual mode: declared favorites -> WrappedData (no percentiles, no receipts)
 * ------------------------------------------------------------------------- */

export function buildManualWrapped(input: ManualInput, meta: MetadataResponse = { tracks: {}, artists: {} }): WrappedData {
  const minutes = Math.round(clamp(input.hoursPerDay, 0, 24) * 60 * 365 * 0.92);
  const flat = Array(12).fill(1);
  // Synthetic weights so ranks keep their order: 5,4,3,2,1
  const weight = (i: number, n: number) => n - i;

  const topArtists: RankedArtist[] = input.artists.slice(0, 5).map((a, i, arr) => {
    const key = a.name.toLowerCase();
    const m = meta.artists[key];
    return {
      rank: i + 1,
      key,
      name: a.name,
      imageUrl: a.imageUrl ?? m?.imageUrl,
      genres: (a.genres ?? m?.genres ?? []).map(titleCaseGenre),
      plays: weight(i, arr.length),
      minutes: 0,
      months: flat,
      peakMonth: 0,
      share: 0,
    };
  });
  const topTracks: RankedTrack[] = input.tracks.slice(0, 5).map((t, i, arr) => ({
    rank: i + 1,
    key: `${t.artist.toLowerCase()}::${t.title.toLowerCase()}`,
    title: t.title,
    artist: t.artist,
    artworkUrl: t.artworkUrl,
    previewUrl: t.previewUrl,
    plays: weight(i, arr.length),
    minutes: 0,
    months: flat,
    peakMonth: 0,
    firstPlayedAt: 0,
  }));
  const topAlbums: RankedAlbum[] = (input.albums ?? []).slice(0, 5).map((al, i, arr) => ({
    rank: i + 1,
    key: `${al.artist.toLowerCase()}::${al.title.toLowerCase()}`,
    title: al.title,
    artist: al.artist,
    artworkUrl: al.artworkUrl,
    plays: weight(i, arr.length),
    minutes: 0,
    months: flat,
    peakMonth: 0,
  }));

  let topGenres: RankedGenre[];
  if (input.genres && input.genres.length) {
    topGenres = input.genres.slice(0, 5).map((g, i) => ({ rank: i + 1, name: titleCaseGenre(g), share: 0 }));
  } else {
    const artistMeta: Record<string, ArtistMeta> = {};
    topArtists.forEach((a) => (artistMeta[a.key] = { key: a.key, genres: a.genres }));
    topGenres = rankGenres(
      topArtists.map((a) => ({ key: a.key, plays: a.plays })),
      artistMeta,
    ).ranked.slice(0, 5);
  }

  const trackMeta: Record<string, TrackMeta> = {};
  input.tracks.forEach((t, i) => {
    trackMeta[topTracks[i]?.key ?? ''] = { key: topTracks[i]?.key ?? '', releaseYear: t.releaseYear };
  });
  const age = listeningAge(input.year, topTracks.map((t) => ({ key: t.key, plays: t.plays })), trackMeta);

  const status: WrappedData['soundStatus'] =
    topArtists.length >= 1 && input.genres && input.genres.length >= 4
      ? { id: 'open-relationship', stat: { kind: 'genres', value: input.genres.length } }
      : { id: 'married', stat: { kind: 'top-artist-days', value: 0, artist: topArtists[0]?.name } };

  return {
    schemaVersion: 1,
    year: input.year,
    displayName: input.displayName,
    generatedAt: new Date().toISOString(),
    sources: ['manual'],
    dataKind: 'declared',
    minutesListened: minutes,
    minutesTier: minutesTier(minutes),
    totals: {
      plays: 0,
      tracks: topTracks.length,
      artists: topArtists.length,
      albums: topAlbums.length,
      genres: topGenres.length,
      activeDays: 0,
    },
    topTracks,
    topArtists,
    topAlbums,
    topGenres,
    listeningAge: age,
    soundStatus: status,
    artistCards: topArtists.map((a, i) => ({
      rank: i + 1,
      artistKey: a.key,
      name: a.name,
      imageUrl: a.imageUrl,
      firstPlayedAt: 0,
      topTrack: {
        title: topTracks.find((t) => t.artist.toLowerCase() === a.name.toLowerCase())?.title ?? '',
      },
      distinctTracks: 0,
      days: 0,
      minutes: 0,
      power: 1000 - i * 90,
    })),
    timeMachine: [],
  };
}

/* ----------------------------------------------------------------------------
 * Playlist mode: an ordered list of songs (e.g. YouTube Music "Recap",
 * Apple Music "Replay"). There are no play counts, so each position gets a
 * weight that decays with rank and every ranking is derived from those weights.
 * ------------------------------------------------------------------------- */

/** Weight of a playlist position (1 = top). */
export const rankWeight = (rank: number) => 1 / Math.pow(rank, 0.7);

interface RankedTrackRow {
  key: string;
  rank: number;
  weight: number;
  title: string;
  artist: string;
  artistKey: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
}

function rankedRows(input: RankedInput): RankedTrackRow[] {
  const seen = new Set<string>();
  const rows: RankedTrackRow[] = [];
  for (const t of input.tracks) {
    if (!t.title || !t.artist) continue;
    const key = trackKey(t.artist, t.title);
    if (seen.has(key)) continue; // same song from two different videos
    seen.add(key);
    const rank = rows.length + 1;
    rows.push({
      key,
      rank,
      weight: rankWeight(rank),
      title: t.title,
      artist: primaryArtist(cleanArtistName(t.artist)),
      artistKey: artistKey(t.artist),
      album: t.album,
      artworkUrl: t.artworkUrl,
      previewUrl: t.previewUrl,
    });
  }
  return rows;
}

/** Metadata needed for a playlist: every song (artwork/year/genres) + top artists. */
export function metadataRequestForRanked(input: RankedInput): MetadataRequest {
  const rows = rankedRows(input);
  const artists = new Map<string, { key: string; name: string; weight: number }>();
  for (const r of rows) {
    const a = artists.get(r.artistKey) ?? { key: r.artistKey, name: r.artist, weight: 0 };
    a.weight += r.weight;
    artists.set(r.artistKey, a);
  }
  return {
    tracks: rows.slice(0, 200).map((r) => ({ key: r.key, title: r.title, artist: r.artist, album: r.album })),
    artists: [...artists.values()]
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 60)
      .map(({ key, name }) => ({ key, name })),
  };
}

export function buildRankedWrapped(input: RankedInput, meta: MetadataResponse = { tracks: {}, artists: {} }): WrappedData {
  const rows = rankedRows(input);
  const totalWeight = rows.reduce((s, r) => s + r.weight, 0) || 1;
  const flat = Array(12).fill(1);
  const score = (w: number) => Math.max(1, Math.round(w * 1000));

  // artists
  const artistMap = new Map<string, { key: string; name: string; weight: number; songs: RankedTrackRow[] }>();
  for (const r of rows) {
    const a = artistMap.get(r.artistKey) ?? { key: r.artistKey, name: r.artist, weight: 0, songs: [] };
    a.weight += r.weight;
    a.songs.push(r);
    artistMap.set(r.artistKey, a);
  }
  const artists = [...artistMap.values()].sort((a, b) => b.weight - a.weight || a.songs[0].rank - b.songs[0].rank);

  // albums
  const albumMap = new Map<string, { key: string; title: string; artist: string; weight: number; songs: RankedTrackRow[] }>();
  for (const r of rows) {
    const title = r.album ?? meta.tracks[r.key]?.album;
    if (!title) continue;
    const key = albumKey(r.artist, title);
    const al = albumMap.get(key) ?? { key, title, artist: r.artist, weight: 0, songs: [] };
    al.weight += r.weight;
    al.songs.push(r);
    albumMap.set(key, al);
  }
  const albumsAll = [...albumMap.values()].sort((a, b) => b.weight - a.weight);
  const multi = albumsAll.filter((a) => a.songs.length >= 2);
  const albums = multi.length >= 5 ? multi : albumsAll;

  const art = (r: RankedTrackRow) => r.artworkUrl ?? meta.tracks[r.key]?.artworkUrl;
  const preview = (r: RankedTrackRow) => r.previewUrl ?? meta.tracks[r.key]?.previewUrl;

  const topTracks: RankedTrack[] = rows.slice(0, TOP_N).map((r) => ({
    rank: r.rank,
    key: r.key,
    title: r.title,
    artist: r.artist,
    album: r.album ?? meta.tracks[r.key]?.album,
    artworkUrl: art(r),
    previewUrl: preview(r),
    plays: score(r.weight),
    minutes: 0,
    months: flat,
    peakMonth: 0,
    firstPlayedAt: 0,
  }));

  const topArtists: RankedArtist[] = artists.slice(0, TOP_N).map((a, i) => ({
    rank: i + 1,
    key: a.key,
    name: a.name,
    imageUrl: meta.artists[a.key]?.imageUrl,
    genres: (meta.artists[a.key]?.genres ?? []).map(titleCaseGenre),
    plays: score(a.weight),
    minutes: 0,
    months: flat,
    peakMonth: 0,
    share: a.weight / totalWeight,
  }));

  const topAlbums: RankedAlbum[] = albums.slice(0, TOP_N).map((al, i) => ({
    rank: i + 1,
    key: al.key,
    title: al.title,
    artist: al.artist,
    artworkUrl: art(al.songs[0]),
    plays: score(al.weight),
    minutes: 0,
    months: flat,
    peakMonth: 0,
  }));

  // genres: artist weights x artist genres (fallback: album genres of their best song)
  const artistMeta: Record<string, ArtistMeta> = {};
  for (const a of artists) {
    const fromArtist = meta.artists[a.key]?.genres ?? [];
    const fromTrack = meta.tracks[a.songs[0].key]?.genres ?? [];
    artistMeta[a.key] = { key: a.key, genres: fromArtist.length ? fromArtist : fromTrack };
  }
  const { ranked: topGenres, distinct: distinctGenres } = rankGenres(
    artists.slice(0, 60).map((a) => ({ key: a.key, plays: score(a.weight), topTrackKey: a.songs[0].key })),
    artistMeta,
  );

  const age = listeningAge(
    input.year,
    rows.map((r) => ({ key: r.key, plays: score(r.weight) })),
    meta.tracks,
  );

  // relationship status from how concentrated the ranking is
  const s1 = artists[0] ? artists[0].weight / totalWeight : 0;
  const s2 = artists[1] ? artists[1].weight / totalWeight : 0;
  let soundStatus: WrappedData['soundStatus'];
  if (artists[0] && s1 >= 0.12 && s2 < s1 * 0.6) {
    soundStatus = { id: 'married', stat: { kind: 'top-artist-songs', value: artists[0].songs.length, artist: artists[0].name } };
  } else if (artists[1] && s2 >= 0.07 && s2 >= s1 * 0.7) {
    soundStatus = {
      id: 'love-triangle',
      stat: { kind: 'top-two-share', value: Math.round((s1 + s2) * 100), artist: `${artists[0].name} & ${artists[1].name}` },
    };
  } else if (rows.length >= 20 && artists.length / rows.length >= 0.75) {
    soundStatus = { id: 'single', stat: { kind: 'distinct-artists', value: artists.length } };
  } else if (distinctGenres >= 12 && (topGenres[0]?.share ?? 1) < 0.2) {
    soundStatus = { id: 'open-relationship', stat: { kind: 'genres', value: distinctGenres } };
  } else if (artists[0] && s1 >= 0.08) {
    soundStatus = { id: 'married', stat: { kind: 'top-artist-songs', value: artists[0].songs.length, artist: artists[0].name } };
  } else {
    soundStatus = { id: 'its-complicated', stat: { kind: 'distinct-artists', value: artists.length } };
  }

  const maxWeight = artists[0]?.weight ?? 1;
  const artistCards: ArtistCard[] = artists.slice(0, 5).map((a, i) => {
    const top = a.songs[0];
    return {
      rank: i + 1,
      artistKey: a.key,
      name: a.name,
      imageUrl: meta.artists[a.key]?.imageUrl,
      firstPlayedAt: 0,
      topTrack: { title: top.title, previewUrl: preview(top), artworkUrl: art(top) },
      distinctTracks: a.songs.length,
      days: 0,
      minutes: 0,
      power: clamp(Math.round(250 + 650 * (a.weight / maxWeight) + Math.min(100, a.songs.length * 10)), 1, 1000),
    };
  });

  const minutes = Math.round(clamp(input.hoursPerDay, 0, 24) * 60 * 365 * 0.92);

  return {
    schemaVersion: 1,
    year: input.year,
    displayName: input.displayName,
    generatedAt: new Date().toISOString(),
    sources: [input.source],
    dataKind: 'ranked',
    playlistTitle: input.playlistTitle,
    minutesListened: minutes,
    minutesTier: minutesTier(minutes),
    totals: {
      plays: 0,
      tracks: rows.length,
      artists: artists.length,
      albums: albumsAll.length,
      genres: distinctGenres,
      activeDays: 0,
    },
    topTracks,
    topArtists,
    topAlbums,
    topGenres,
    listeningAge: age,
    soundStatus,
    listeningPlace: listeningPlaceFromGenres(topGenres),
    artistCards,
    timeMachine: [],
  };
}
