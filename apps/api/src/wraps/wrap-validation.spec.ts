import { stripServerFields, validateWrappedData } from './wrap-validation';

const valid = {
  schemaVersion: 1,
  year: 2026,
  dataKind: 'measured',
  minutesListened: 1234,
  totals: {},
  sources: ['deezer'],
  topTracks: [{ key: 'a::b', title: 'B', artist: 'A', rank: 1 }],
  topArtists: [{ key: 'a', name: 'A', rank: 1 }],
  topAlbums: [],
  topGenres: [{ name: 'pop', rank: 1 }],
  artistCards: [],
  timeMachine: [],
};

describe('validateWrappedData', () => {
  it('accepts a minimal valid payload', () => {
    expect(validateWrappedData(valid, new Date('2026-12-01'))).toEqual([]);
  });

  it('rejects wrong versions, years and oversized arrays', () => {
    const errors = validateWrappedData(
      { ...valid, schemaVersion: 2, year: 1990, topTracks: new Array(51).fill(valid.topTracks[0]) },
      new Date('2026-12-01'),
    );
    expect(errors).toEqual(
      expect.arrayContaining(['data.schemaVersion must be 1', 'data.year must be a valid year', 'data.topTracks has more than 50 items']),
    );
    expect(validateWrappedData(null)).toEqual(['data must be an object']);
  });

  it('strips server-owned fields', () => {
    const stripped = stripServerFields({ ...valid, topPercent: 1, usersCount: 5, audioTwin: {} } as never);
    expect(stripped).not.toHaveProperty('topPercent');
    expect(stripped).not.toHaveProperty('usersCount');
    expect(stripped).not.toHaveProperty('audioTwin');
  });
});
