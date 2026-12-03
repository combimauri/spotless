import type { RankedArtist, RankedGenre, RankedTrack, WrappedData } from '@spotless/wrapped-core';
import { artistKey } from '@spotless/wrapped-core';
import { countryFromChartTitle } from './country-codes';
import { RawChartTrack, buildCountryProfile, cosine, matchCountry } from './country-twin';

const artist = (name: string, rank: number, genres: string[] = []): RankedArtist => ({
  rank, key: artistKey(name), name, genres, plays: 10, minutes: 0, months: [], peakMonth: 0, share: 0,
});
const genre = (name: string, rank: number): RankedGenre => ({ rank, name, share: 0 });
const track = (title: string, a: string, rank: number): RankedTrack => ({
  rank, key: `${artistKey(a)}::${title.toLowerCase()}`, title, artist: a, plays: 1, minutes: 0, months: [], peakMonth: 0, firstPlayedAt: 0,
});
const chart = (rows: [string, string, string[], boolean?][]): RawChartTrack[] =>
  rows.map(([title, a, genres, preview = true], i) => ({ title, artist: a, genres, deezerId: 1000 + i, hasPreview: preview }));

const wrap = (artists: string[], genres: string[], tracks: [string, string][] = []) =>
  ({
    topArtists: artists.map((a, i) => artist(a, i + 1)),
    topGenres: genres.map((g, i) => genre(g, i + 1)),
    topTracks: tracks.map(([t, a], i) => track(t, a, i + 1)),
  }) as Pick<WrappedData, 'topArtists' | 'topGenres' | 'topTracks'>;

const CL = buildCountryProfile('CL', chart([
  ['Hit Latino', 'Bad Bunny', ['Latin Music', 'Reggaeton']],
  ['Otra', 'Karol G', ['Latin Music']],
  ['Rock CL', 'Los Bunkers', ['Rock']],
]));
const GB = buildCountryProfile('GB', chart([
  ['Brit 1', 'Arctic Monkeys', ['Alternative', 'Rock']],
  ['Brit 2', 'Radiohead', ['Alternative']],
  ['No preview', 'Oasis', ['Rock'], false],
  ['Brit 3', 'Coldplay', ['Pop']],
]));
const BO = buildCountryProfile('BO', chart([['Hit BO', 'Bad Bunny', ['Latin Music']]]));

describe('countryFromChartTitle', () => {
  it('maps plain country charts and ignores editions', () => {
    expect(countryFromChartTitle('Top Chile')).toBe('CL');
    expect(countryFromChartTitle('Top USA')).toBe('US');
    expect(countryFromChartTitle('Top South Korea')).toBe('KR');
    expect(countryFromChartTitle('Top Chile 2025')).toBeNull();
    expect(countryFromChartTitle('Top Mujeres Chile')).toBeNull();
    expect(countryFromChartTitle('Top Worldwide')).toBeNull();
  });
});

describe('buildCountryProfile', () => {
  it('weights artists and genres by chart position', () => {
    expect(CL.artists[artistKey('Bad Bunny')]).toBeGreaterThan(CL.artists[artistKey('Los Bunkers')]);
    expect(CL.genres['latin music']).toBeGreaterThan(CL.genres['rock']);
    expect(CL.tracks[0]).toMatchObject({ rank: 1, artistKey: artistKey('Bad Bunny'), genres: ['latin music', 'reggaeton'] });
  });
});

describe('cosine', () => {
  it('is 1 for identical, 0 for disjoint', () => {
    expect(cosine({ a: 1, b: 2 }, { a: 1, b: 2 })).toBeCloseTo(1);
    expect(cosine({ a: 1 }, { b: 1 })).toBe(0);
  });
});

describe('matchCountry', () => {
  it('picks the country whose chart is closest (artists + genres)', () => {
    const m = matchCountry(wrap(['Radiohead', 'Arctic Monkeys', 'Muse'], ['Alternative', 'Rock']), [CL, GB]);
    expect(m?.profile.country).toBe('GB');
    expect(m?.sharedArtists).toEqual(['Radiohead', 'Arctic Monkeys']);
    expect(m?.sharedGenre).toBe('Alternative');
    expect(m?.similarity).toBeGreaterThan(0.3);
  });

  it('matches by genre when no artist overlaps (niche taste)', () => {
    const m = matchCountry(wrap(['Some Indie Band'], ['Rock', 'Alternative']), [CL, GB]);
    expect(m?.profile.country).toBe('GB');
    expect(m?.sharedArtists).toEqual([]);
  });

  it("skips the visitor's own country", () => {
    const listener = wrap(['Bad Bunny'], ['Latin Music']);
    expect(matchCountry(listener, [BO, CL])?.profile.country).toBe('BO');
    expect(matchCountry(listener, [BO, CL], 'bo')?.profile.country).toBe('CL');
  });

  it('suggests a popular song there that is not in your top, with a preview', () => {
    const m = matchCountry(wrap(['Radiohead'], ['Alternative'], [['Brit 2', 'Radiohead']]), [GB]);
    // Radiohead's chart song is already yours → next best in your genres with preview
    expect(m?.suggestion?.title).toBe('Brit 1');
  });

  it('prefers discovering a new artist in your genres over one you already play', () => {
    const m = matchCountry(wrap(['Arctic Monkeys'], ['Alternative', 'Rock']), [GB]);
    // Arctic Monkeys is yours → suggest Radiohead (new to you, same genre) instead
    expect(m?.suggestion?.artist).toBe('Radiohead');
  });

  it('never suggests a song without preview when one with preview exists', () => {
    const m = matchCountry(wrap(['Oasis'], ['Rock']), [GB]);
    expect(m?.suggestion?.hasPreview).toBe(true);
  });

  it('returns undefined without data or profiles', () => {
    expect(matchCountry(wrap([], []), [CL])).toBeUndefined();
    expect(matchCountry(wrap(['X'], ['Pop']), [])).toBeUndefined();
  });
});
