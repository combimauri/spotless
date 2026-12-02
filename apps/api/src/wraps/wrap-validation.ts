import type { WrappedData } from '@spotless/wrapped-core';

const LIMITS: Record<string, number> = {
  topTracks: 50,
  topArtists: 50,
  topAlbums: 50,
  topGenres: 50,
  artistCards: 10,
  timeMachine: 30,
  sources: 10,
};

const DATA_KINDS = ['measured', 'declared', 'ranked'];
const MAX_MINUTES = 366 * 24 * 60;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Sanity checks for a client-built WrappedData. Returns a list of problems (empty = ok).
 * This is not a full schema validation: it guards what the API reads and stores.
 */
export function validateWrappedData(data: unknown, now = new Date()): string[] {
  const errors: string[] = [];
  if (!isObject(data)) return ['data must be an object'];
  if (data['schemaVersion'] !== 1) errors.push('data.schemaVersion must be 1');
  const year = data['year'];
  if (typeof year !== 'number' || !Number.isInteger(year) || year < 2000 || year > now.getUTCFullYear() + 1)
    errors.push('data.year must be a valid year');
  if (!DATA_KINDS.includes(data['dataKind'] as string)) errors.push("data.dataKind must be 'measured', 'declared' or 'ranked'");
  const minutes = data['minutesListened'];
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0 || minutes > MAX_MINUTES)
    errors.push('data.minutesListened must be a number between 0 and 527040');
  if (data['displayName'] !== undefined && (typeof data['displayName'] !== 'string' || data['displayName'].length > 80))
    errors.push('data.displayName must be a string of at most 80 characters');
  for (const field of ['topTracks', 'topArtists', 'topAlbums', 'topGenres', 'artistCards', 'timeMachine', 'sources']) {
    const value = data[field];
    if (!Array.isArray(value)) errors.push(`data.${field} must be an array`);
    else if (value.length > LIMITS[field]) errors.push(`data.${field} has more than ${LIMITS[field]} items`);
  }
  if (!isObject(data['totals'])) errors.push('data.totals must be an object');
  if (Array.isArray(data['topArtists'])) {
    (data['topArtists'] as unknown[]).forEach((a, i) => {
      if (!isObject(a) || typeof a['key'] !== 'string' || typeof a['name'] !== 'string' || typeof a['rank'] !== 'number')
        errors.push(`data.topArtists[${i}] needs key, name and rank`);
    });
  }
  if (Array.isArray(data['topTracks'])) {
    (data['topTracks'] as unknown[]).forEach((t, i) => {
      if (!isObject(t) || typeof t['key'] !== 'string' || typeof t['title'] !== 'string' || typeof t['artist'] !== 'string')
        errors.push(`data.topTracks[${i}] needs key, title and artist`);
    });
  }
  if (Array.isArray(data['topGenres'])) {
    (data['topGenres'] as unknown[]).forEach((g, i) => {
      if (!isObject(g) || typeof g['name'] !== 'string') errors.push(`data.topGenres[${i}] needs a name`);
    });
  }
  return errors.slice(0, 20);
}

/** Drop the fields the API owns so clients cannot forge them. */
export function stripServerFields(data: WrappedData): WrappedData {
  const rest: Partial<WrappedData> = { ...data };
  delete rest.topPercent;
  delete rest.usersCount;
  delete rest.audioTwin;
  return rest as WrappedData;
}
