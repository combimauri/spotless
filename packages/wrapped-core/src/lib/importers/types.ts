import type { Play, PlaySource } from '../types';

/** A file handed to the importers (raw export file or .zip archive). */
export interface ImportFile {
  name: string;
  data: Uint8Array;
}

export interface DetectedFile {
  source: PlaySource;
  fileName: string;
  /** Plays this file contributed (0 for helper files such as Apple's "Recently Played Tracks"). */
  plays: number;
}

export interface ImportResult {
  /** Deduplicated plays, sorted by playedAt ascending. */
  plays: Play[];
  detected: DetectedFile[];
  /** Human-readable, English, short. */
  warnings: string[];
  /** Distinct years found (local time), newest first. */
  years: number[];
}

export interface ImportProgress {
  file: string;
  done: number;
  total: number;
}

/** A leaf file after zip expansion. `path` keeps the archive path for messages. */
export interface LeafFile {
  path: string;
  /** Base name, without folders. */
  name: string;
  data: Uint8Array;
  /** True when the user picked this file directly (not found inside an archive). */
  topLevel: boolean;
}

/** Output of a single-file parser. */
export interface ParsedFile {
  source: PlaySource;
  plays: Play[];
  warnings: string[];
}
