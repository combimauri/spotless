import { albumKey, artistKey, cleanArtistName, cleanDisplay, cleanTrackTitle, primaryArtist, trackKey } from './normalize';
import type {
  AlbumAggregate,
  ArtistAggregate,
  MetadataRequest,
  Play,
  PlayAggregates,
  PlaySource,
  TrackAggregate,
} from './types';

/** Plays shorter than this (when duration is known) are ignored, like most services do. */
export const MIN_PLAY_MS = 30_000;

const dayId = (d: Date) => d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();

interface Mutable {
  plays: number;
  msPlayed: number;
  months: number[];
  firstPlayedAt: number;
  daySet: Set<number>;
  skips: number;
}

const blank = (): Mutable => ({
  plays: 0,
  msPlayed: 0,
  months: Array(12).fill(0),
  firstPlayedAt: Number.POSITIVE_INFINITY,
  daySet: new Set<number>(),
  skips: 0,
});

function bump(m: Mutable, play: Play, date: Date, day: number) {
  m.plays++;
  m.msPlayed += play.msPlayed ?? 0;
  m.months[date.getMonth()]++;
  if (play.playedAt < m.firstPlayedAt) m.firstPlayedAt = play.playedAt;
  m.daySet.add(day);
  if (play.skipped) m.skips++;
}

/** Distinct calendar years present in the plays (local time), newest first. */
export function yearsIn(plays: Play[]): number[] {
  const years = new Set<number>();
  for (const p of plays) years.add(new Date(p.playedAt).getFullYear());
  return [...years].sort((a, b) => b - a);
}

/**
 * Aggregate the plays of one calendar year (local time of the runtime).
 * `earlierArtistKeys` lets us count "discovered" artists (first heard this year).
 */
export function aggregatePlays(
  allPlays: Play[],
  year: number,
  earlierArtistKeys: Set<string> = new Set(),
): PlayAggregates {
  const tracks = new Map<string, Mutable & { title: string; artist: string; artistKey: string; album?: string; unknown: number }>();
  const artists = new Map<string, Mutable & { name: string; trackCounts: Map<string, number> }>();
  const albums = new Map<string, Mutable & { title: string; artist: string; artistKey: string; trackSet: Set<string> }>();
  const hours = Array(24).fill(0);
  const weekdays = Array(7).fill(0);
  const activeDays = new Set<number>();
  const sources = new Set<PlaySource>();
  let totalPlays = 0;
  let knownMs = 0;
  let unknownDurationPlays = 0;
  let firstPlay: PlayAggregates['firstPlay'];

  for (const play of allPlays) {
    if (!play.track || !play.artist) continue;
    const date = new Date(play.playedAt);
    if (date.getFullYear() !== year) continue;
    if (play.msPlayed !== undefined && play.msPlayed < MIN_PLAY_MS) continue;

    const day = dayId(date);
    const artistName = primaryArtist(cleanArtistName(play.artist));
    const aKey = artistKey(play.artist);
    const tKey = trackKey(play.artist, play.track);

    totalPlays++;
    sources.add(play.source);
    hours[date.getHours()]++;
    weekdays[date.getDay()]++;
    activeDays.add(day);
    if (play.msPlayed !== undefined) knownMs += play.msPlayed;
    else unknownDurationPlays++;
    if (!firstPlay || play.playedAt < firstPlay.playedAt) firstPlay = { trackKey: tKey, playedAt: play.playedAt };

    let t = tracks.get(tKey);
    if (!t) {
      t = { ...blank(), title: cleanTrackTitle(play.track), artist: artistName, artistKey: aKey, album: play.album ? cleanDisplay(play.album) : undefined, unknown: 0 };
      tracks.set(tKey, t);
    }
    if (!t.album && play.album) t.album = cleanDisplay(play.album);
    if (play.msPlayed === undefined) t.unknown++;
    bump(t, play, date, day);

    let a = artists.get(aKey);
    if (!a) {
      a = { ...blank(), name: artistName, trackCounts: new Map() };
      artists.set(aKey, a);
    }
    a.trackCounts.set(tKey, (a.trackCounts.get(tKey) ?? 0) + 1);
    bump(a, play, date, day);

    if (play.album) {
      const alKey = albumKey(play.artist, play.album);
      let al = albums.get(alKey);
      if (!al) {
        al = { ...blank(), title: cleanDisplay(play.album), artist: artistName, artistKey: aKey, trackSet: new Set() };
        albums.set(alKey, al);
      }
      al.trackSet.add(tKey);
      bump(al, play, date, day);
    }
  }

  const finish = <T extends Mutable>(m: T) => ({
    plays: m.plays,
    msPlayed: m.msPlayed,
    months: m.months,
    firstPlayedAt: m.firstPlayedAt,
    days: m.daySet.size,
    skips: m.skips,
  });
  const byPlays = <T extends { plays: number; msPlayed: number }>(x: T, y: T) =>
    y.plays - x.plays || y.msPlayed - x.msPlayed;

  const trackList: TrackAggregate[] = [...tracks.entries()]
    .map(([key, t]) => ({
      key,
      ...finish(t),
      title: t.title,
      artist: t.artist,
      artistKey: t.artistKey,
      album: t.album,
      playsWithoutDuration: t.unknown,
    }))
    .sort(byPlays);

  const artistList: ArtistAggregate[] = [...artists.entries()]
    .map(([key, a]) => {
      let topTrackKey = '';
      let best = -1;
      for (const [k, c] of a.trackCounts) {
        if (c > best) {
          best = c;
          topTrackKey = k;
        }
      }
      return { key, ...finish(a), name: a.name, distinctTracks: a.trackCounts.size, topTrackKey };
    })
    .sort(byPlays);

  const albumList: AlbumAggregate[] = [...albums.entries()]
    .map(([key, al]) => ({
      key,
      ...finish(al),
      title: al.title,
      artist: al.artist,
      artistKey: al.artistKey,
      distinctTracks: al.trackSet.size,
    }))
    .sort(byPlays);

  let discoveredArtists = 0;
  for (const key of artists.keys()) if (!earlierArtistKeys.has(key)) discoveredArtists++;

  return {
    year,
    sources: [...sources],
    totalPlays,
    knownMs,
    unknownDurationPlays,
    tracks: trackList,
    artists: artistList,
    albums: albumList,
    firstPlay,
    hours,
    weekdays,
    activeDays: activeDays.size,
    discoveredArtists,
  };
}

/**
 * Aggregate the target year plus every earlier year present in the data
 * (used for Time Machine and "discovered artists").
 */
export function aggregateHistory(plays: Play[], year: number): { current: PlayAggregates; previous: PlayAggregates[] } {
  const years = yearsIn(plays).filter((y) => y < year).sort((a, b) => a - b);
  const seen = new Set<string>();
  const previous: PlayAggregates[] = [];
  for (const y of years) {
    const agg = aggregatePlays(plays, y, new Set(seen));
    for (const a of agg.artists) seen.add(a.key);
    previous.push(agg);
  }
  const current = aggregatePlays(plays, year, seen);
  return { current, previous: previous.reverse() };
}

export const METADATA_LIMITS = { tracks: 150, artists: 60, previousYearTracks: 30 } as const;

/** Which tracks/artists need artwork, genres, durations, release years. */
export function metadataRequestFor(current: PlayAggregates, previous: PlayAggregates[] = []): MetadataRequest {
  const tracks = new Map<string, MetadataRequest['tracks'][number]>();
  const addTrack = (t: TrackAggregate) => {
    if (!tracks.has(t.key)) tracks.set(t.key, { key: t.key, title: t.title, artist: t.artist, album: t.album });
  };
  current.tracks.slice(0, METADATA_LIMITS.tracks).forEach(addTrack);
  // top track of each top artist (trading cards / genre samples)
  const byKey = new Map(current.tracks.map((t) => [t.key, t]));
  for (const a of current.artists.slice(0, 20)) {
    const t = byKey.get(a.topTrackKey);
    if (t) addTrack(t);
  }
  // one representative track per top album (album artwork)
  for (const al of current.albums.slice(0, 20)) {
    const t = current.tracks.find((x) => x.album && x.artistKey === al.artistKey && x.album === al.title);
    if (t) addTrack(t);
  }
  if (current.firstPlay) {
    const t = byKey.get(current.firstPlay.trackKey);
    if (t) addTrack(t);
  }
  for (const p of previous) p.tracks.slice(0, METADATA_LIMITS.previousYearTracks).forEach(addTrack);

  const artists = new Map<string, MetadataRequest['artists'][number]>();
  current.artists.slice(0, METADATA_LIMITS.artists).forEach((a) => artists.set(a.key, { key: a.key, name: a.name }));
  for (const p of previous) {
    const top = p.artists[0];
    if (top && !artists.has(top.key)) artists.set(top.key, { key: top.key, name: top.name });
  }
  return { tracks: [...tracks.values()], artists: [...artists.values()] };
}
