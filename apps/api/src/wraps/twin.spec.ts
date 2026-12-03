import type { RankedArtist } from '@spotless/wrapped-core';
import { artistVectorFrom, cosineSimilarity, topPercentFrom } from './twin';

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
