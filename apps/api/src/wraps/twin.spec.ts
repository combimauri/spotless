import type { RankedArtist, RankedGenre, RankedTrack } from '@spotless/wrapped-core';
import { artistVectorFrom, buildAudioTwin, cosineSimilarity, pickTwin, topPercentFrom } from './twin';

const artist = (rank: number, key: string, share = 0): RankedArtist => ({
  rank,
  key,
  name: key.toUpperCase(),
  genres: [],
  plays: 10,
  minutes: 10,
  months: new Array(12).fill(0),
  peakMonth: 0,
  share,
});
const track = (rank: number, key: string, title: string, artistName: string): RankedTrack => ({
  rank,
  key,
  title,
  artist: artistName,
  plays: 1,
  minutes: 1,
  months: new Array(12).fill(0),
  peakMonth: 0,
  firstPlayedAt: 0,
});
const genre = (rank: number, name: string): RankedGenre => ({ rank, name, share: 0.1 });

describe('cosineSimilarity', () => {
  it('is 1 for identical vectors and 0 for disjoint ones', () => {
    expect(cosineSimilarity({ a: 0.5, b: 0.5 }, { a: 0.5, b: 0.5 })).toBeCloseTo(1);
    expect(cosineSimilarity({ a: 1 }, { b: 1 })).toBe(0);
    expect(cosineSimilarity({}, { b: 1 })).toBe(0);
  });

  it('is scale invariant', () => {
    expect(cosineSimilarity({ a: 1, b: 2 }, { a: 10, b: 20 })).toBeCloseTo(1);
    expect(cosineSimilarity({ a: 1, b: 1 }, { a: 1 })).toBeCloseTo(Math.SQRT1_2);
  });
});

describe('artistVectorFrom', () => {
  it('uses share when known and 1/rank otherwise', () => {
    expect(artistVectorFrom({ topArtists: [artist(1, 'a', 0.3), artist(2, 'b')] })).toEqual({ a: 0.3, b: 0.5 });
  });
});

describe('pickTwin', () => {
  const mine = { a: 0.5, b: 0.3, c: 0.2 };

  it('picks the most similar candidate above the threshold', () => {
    const best = pickTwin(mine, [
      { id: 'x', artistVector: { a: 0.1, z: 0.9 } },
      { id: 'y', artistVector: { a: 0.4, b: 0.4 } },
      { id: 'w', artistVector: { q: 1 } },
    ]);
    expect(best?.candidate.id).toBe('y');
    expect(best?.similarity).toBeGreaterThan(0.8);
  });

  it('returns null when nobody passes the threshold', () => {
    expect(pickTwin(mine, [{ id: 'x', artistVector: { c: 0.01, z: 1 } }], 0.15)).toBeNull();
    expect(pickTwin(mine, [])).toBeNull();
  });
});

describe('buildAudioTwin', () => {
  const me = {
    topArtists: [artist(1, 'a'), artist(2, 'b'), artist(3, 'c'), artist(4, 'd'), artist(5, 'e')],
    topGenres: [genre(1, 'Reggaeton'), genre(2, 'Indie Pop')],
    topTracks: [track(1, 'a::one', 'One', 'A')],
  };
  const twin = {
    topArtists: [artist(1, 'e'), artist(2, 'd'), artist(3, 'b'), artist(4, 'a'), artist(5, 'zz')],
    topGenres: [genre(1, 'indie pop'), genre(2, 'reggaeton')],
    topTracks: [track(1, 'a::one', 'One', 'A'), track(2, 'zz::two', 'Two', 'ZZ')],
  };

  it('exposes only anonymous descriptors', () => {
    const result = buildAudioTwin(me, twin, 0.4567, 'BO');
    expect(result).toEqual({
      country: 'BO',
      similarity: 0.46,
      sharedArtists: ['A', 'B', 'D'],
      sharedGenre: 'Reggaeton',
      suggestion: { title: 'Two', artist: 'ZZ' },
    });
    expect(Object.keys(result)).not.toContain('slug');
    expect(Object.keys(result)).not.toContain('displayName');
  });

  it('omits suggestion and genre when nothing qualifies', () => {
    const result = buildAudioTwin(me, { topArtists: [artist(1, 'a')], topGenres: [], topTracks: [track(1, 'a::one', 'One', 'A')] }, 0.2);
    expect(result.suggestion).toBeUndefined();
    expect(result.sharedGenre).toBeUndefined();
    expect(result.country).toBeUndefined();
    expect(result.sharedArtists).toEqual(['A']);
  });
});

describe('topPercentFrom', () => {
  it('is undefined below 20 wraps', () => {
    expect(topPercentFrom(5, 19)).toBeUndefined();
  });

  it('ranks the top listener near 1% and the bottom one at 100%', () => {
    expect(topPercentFrom(199, 200)).toBe(1);
    expect(topPercentFrom(0, 20)).toBe(100);
    expect(topPercentFrom(90, 100)).toBe(10);
    expect(topPercentFrom(19, 20)).toBe(5);
  });

  it('never goes below 1', () => {
    expect(topPercentFrom(9999, 10000)).toBe(1);
  });
});
