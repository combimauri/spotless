/**
 * Shared contract between the web client, the API and the importers.
 *
 * Flow:
 *   raw source (playlist link / export file / manual picks)
 *     -> Play[]                       (importers, normalized)
 *     -> aggregatePlays()             (pure, runs in browser or server)
 *     -> MetadataRequest              (keys that need artwork/genres/durations)
 *     -> API enrichment               (Deezer / iTunes, cached in Postgres)
 *     -> buildWrapped()               (pure) -> WrappedData
 *     -> API stores it, adds percentile + audio twin, returns a share slug
 */

export type PlaySource =
  | 'apple-music'
  | 'youtube-music'
  | 'deezer'
  | 'generic-csv'
  | 'manual';

/** One normalized listening event. */
export interface Play {
  track: string;
  artist: string;
  album?: string;
  /** Epoch milliseconds (UTC). */
  playedAt: number;
  /** Real listened time when the source knows it (Apple Music, Deezer). */
  msPlayed?: number;
  /** True when the source says the user skipped this play. */
  skipped?: boolean;
  /** ISRC when the source provides it (Deezer export). */
  isrc?: string;
  source: PlaySource;
}

/* ----------------------------------------------------------------------------
 * Keys
 * ------------------------------------------------------------------------- */

/** Stable lowercase keys so "Bad Bunny" and "bad bunny " aggregate together. */
export type ArtistKey = string;
export type TrackKey = string; // `${artistKey}::${normalizedTitle}`
export type AlbumKey = string; // `${artistKey}::${normalizedAlbum}`

/* ----------------------------------------------------------------------------
 * Aggregation output (before metadata)
 * ------------------------------------------------------------------------- */

export interface CountedItem {
  key: string;
  plays: number;
  /** Listened milliseconds when known, otherwise 0 (estimated later). */
  msPlayed: number;
  /** Plays per month, index 0 = January. Length 12. */
  months: number[];
  /** Epoch ms of the first play in the analyzed year. */
  firstPlayedAt: number;
  /** Number of distinct days with at least one play. */
  days: number;
  skips: number;
}

export interface TrackAggregate extends CountedItem {
  title: string;
  artist: string;
  artistKey: ArtistKey;
  album?: string;
  /** Plays whose duration was unknown (need meta.durationMs to estimate). */
  playsWithoutDuration: number;
}

export interface ArtistAggregate extends CountedItem {
  name: string;
  distinctTracks: number;
  /** Track key with most plays for this artist. */
  topTrackKey: TrackKey;
}

export interface AlbumAggregate extends CountedItem {
  title: string;
  artist: string;
  artistKey: ArtistKey;
  distinctTracks: number;
}

export interface PlayAggregates {
  year: number;
  sources: PlaySource[];
  totalPlays: number;
  /** Sum of msPlayed for plays where it is known. */
  knownMs: number;
  /** Plays where msPlayed is unknown. */
  unknownDurationPlays: number;
  tracks: TrackAggregate[]; // sorted desc by plays
  artists: ArtistAggregate[]; // sorted desc by plays
  albums: AlbumAggregate[]; // sorted desc by plays
  firstPlay?: { trackKey: TrackKey; playedAt: number };
  /** Plays by local hour of day (0-23). */
  hours: number[];
  /** Plays by weekday (0 = Sunday). */
  weekdays: number[];
  /** Count of distinct days with any listening. */
  activeDays: number;
  /** Track keys first heard this year that were never played in earlier years present in the data. */
  discoveredArtists: number;
}

/* ----------------------------------------------------------------------------
 * Metadata (enrichment, served by the API)
 * ------------------------------------------------------------------------- */

export interface MetadataRequest {
  tracks: { key: TrackKey; title: string; artist: string; album?: string }[];
  artists: { key: ArtistKey; name: string }[];
}

export interface TrackMeta {
  key: TrackKey;
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  /** 30-second preview MP3 (Deezer / iTunes). */
  previewUrl?: string;
  durationMs?: number;
  releaseYear?: number;
  genres?: string[];
  /** ISO 639-1 if known. */
  language?: string;
}

export interface ArtistMeta {
  key: ArtistKey;
  name?: string;
  imageUrl?: string;
  genres: string[];
}

export interface MetadataResponse {
  tracks: Record<TrackKey, TrackMeta>;
  artists: Record<ArtistKey, ArtistMeta>;
}

/* ----------------------------------------------------------------------------
 * Final Wrapped
 * ------------------------------------------------------------------------- */

export type MinutesTier = 0 | 1 | 2 | 3 | 4 | 5;

export type SoundStatusId =
  | 'married' // one artist dominates, low skipping
  | 'love-triangle' // two favorites neck and neck
  | 'single' // lots of discovery, no strong favorite
  | 'long-distance' // many languages
  | 'open-relationship' // jumps across genres constantly
  | 'its-complicated'; // erratic / mood swings

export type ListeningPlaceId =
  | 'night-taxi'
  | 'rooftop-sunset'
  | 'basement-show'
  | 'beach-bonfire'
  | 'long-haul-flight'
  | 'laundromat-3am'
  | 'kitchen-dance'
  | 'gym-6am'
  | 'rainy-cabin'
  | 'festival-front-row'
  | 'library-corner'
  | 'road-trip';

export interface RankedTrack {
  rank: number;
  key: TrackKey;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  previewUrl?: string;
  plays: number;
  minutes: number;
  months: number[];
  peakMonth: number; // 0-11
  firstPlayedAt: number;
}

export interface RankedArtist {
  rank: number;
  key: ArtistKey;
  name: string;
  imageUrl?: string;
  genres: string[];
  plays: number;
  minutes: number;
  months: number[];
  peakMonth: number;
  /** Share of total plays (0-1). */
  share: number;
}

export interface RankedAlbum {
  rank: number;
  key: AlbumKey;
  title: string;
  artist: string;
  artworkUrl?: string;
  plays: number;
  minutes: number;
  months: number[];
  peakMonth: number;
  /** Day (epoch ms) with the most listening on this album. */
  peakDay?: number;
}

export interface RankedGenre {
  rank: number;
  name: string;
  /** Weighted score share (0-1). */
  share: number;
  /** Representative track to play when the genre row is tapped. */
  sampleTrackKey?: TrackKey;
}

export interface ArtistCard {
  rank: number;
  artistKey: ArtistKey;
  name: string;
  imageUrl?: string;
  firstPlayedAt: number;
  topTrack: { title: string; previewUrl?: string; artworkUrl?: string };
  distinctTracks: number;
  days: number;
  minutes: number;
  /** 1 - 1000, our own score derived from plays, days and loyalty. */
  power: number;
}

export interface TimeMachineYear {
  year: number;
  minutes: number;
  topArtist?: { name: string; imageUrl?: string };
  topTrack?: { title: string; artist: string; artworkUrl?: string };
}

export interface AudioTwin {
  /** Public, anonymous descriptors only. Legacy: free text or ISO code. */
  country?: string;
  /** ISO 3166-1 alpha-2 of the country whose listening matches yours (Deezer Charts). */
  countryCode?: string;
  sharedArtists: string[];
  sharedGenre?: string;
  similarity: number; // 0-1
  suggestion?: { title: string; artist: string; artworkUrl?: string; previewUrl?: string };
}

export interface WrappedData {
  schemaVersion: 1;
  year: number;
  displayName?: string;
  generatedAt: string; // ISO
  sources: PlaySource[];
  /**
   * 'measured' = real listening history (exports);
   * 'ranked'   = ordered playlist (e.g. YouTube Music Recap / Apple Music Replay), no play counts;
   * 'declared' = manual mode.
   */
  dataKind: 'measured' | 'ranked' | 'declared';
  /** Name of the source playlist for 'ranked' wraps (e.g. "2026 Recap"). */
  playlistTitle?: string;

  minutesListened: number;
  minutesTier: MinutesTier;
  /** Filled by the API: 0-100, "top X%" among Spotless users. */
  topPercent?: number;
  /** Filled by the API: how many people generated a Spotless Wrapped this year. */
  usersCount?: number;

  totals: {
    plays: number;
    tracks: number;
    artists: number;
    albums: number;
    genres: number;
    activeDays: number;
  };

  firstTrack?: RankedTrack & { playedAt: number };
  topTracks: RankedTrack[]; // up to 20
  topArtists: RankedArtist[]; // up to 20
  topAlbums: RankedAlbum[]; // up to 20
  topGenres: RankedGenre[]; // up to 20

  listeningAge?: {
    age: number;
    eraStart: number; // e.g. 2010
    eraEnd: number; // e.g. 2014
    previousAge?: number;
  };

  soundStatus: {
    id: SoundStatusId;
    /** Numbers used to render the explanation line. */
    stat: {
      kind: 'top-artist-days' | 'top-two-share' | 'new-artists' | 'languages' | 'genres' | 'mood-swings' | 'top-artist-songs' | 'distinct-artists';
      value: number;
      artist?: string;
    };
  };

  listeningPlace?: { id: ListeningPlaceId; descriptors: string[] };

  artistCards: ArtistCard[]; // top 5
  timeMachine: TimeMachineYear[];
  audioTwin?: AudioTwin;
}

/** Options for the final build step. */
export interface BuildOptions {
  displayName?: string;
  /** Birth year enables nothing sensitive; only used to skip a listening age that equals real age. */
  birthYear?: number;
  /** Aggregates of previous years present in the same data (for Time Machine + previous listening age). */
  previousYears?: PlayAggregates[];
}

/** Payload for manual mode (declared data). */
export interface ManualInput {
  year: number;
  displayName?: string;
  /** Ordered favorites, max 5 each. */
  artists: { name: string; imageUrl?: string; genres?: string[] }[];
  tracks: { title: string; artist: string; artworkUrl?: string; previewUrl?: string; releaseYear?: number }[];
  albums?: { title: string; artist: string; artworkUrl?: string }[];
  /** Self-estimated average listening hours per day. */
  hoursPerDay: number;
  genres?: string[];
}

/** Payload for playlist mode: an ordered list of songs (rank 1 = favorite). */
export interface RankedInput {
  year: number;
  displayName?: string;
  source: PlaySource;
  playlistTitle?: string;
  /** Self-estimated average listening hours per day (minutes are estimated from it). */
  hoursPerDay: number;
  tracks: {
    title: string;
    artist: string;
    album?: string;
    artworkUrl?: string;
    previewUrl?: string;
    durationMs?: number;
  }[];
}
