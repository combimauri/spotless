import { aggregateHistory, aggregatePlays, metadataRequestFor } from './aggregate';
import { buildManualWrapped, buildRankedWrapped, buildWrapped, listeningAge, listeningPlaceFromGenres, metadataRequestForRanked, minutesTier, normalizePlaceId } from './build';
import { artistKey, trackKey } from './normalize';
import type { MetadataResponse, Play } from './types';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();

function plays(year: number, spec: [string, string, number][], msPlayed?: number): Play[] {
  const out: Play[] = [];
  let day = 0;
  for (const [artist, track, n] of spec) {
    for (let i = 0; i < n; i++) {
      out.push({ artist, track, album: `${artist} LP`, playedAt: at(year, day % 12, 1 + (day % 27), 9 + (i % 12)), msPlayed, source: 'deezer' });
      day++;
    }
  }
  return out;
}

describe('normalize keys', () => {
  it('merges case, accents, features and YouTube suffixes', () => {
    expect(artistKey('Rosalía')).toBe(artistKey('ROSALIA - Topic'));
    expect(trackKey('Bad Bunny', 'DtMF (Official Video)')).toBe(trackKey('bad bunny', 'DtMF'));
    expect(trackKey('Daft Punk feat. Pharrell', 'Get Lucky (feat. Pharrell Williams)')).toBe(trackKey('Daft Punk', 'Get Lucky'));
  });
});

describe('aggregatePlays', () => {
  it('ranks tracks/artists by plays and ignores other years and short plays', () => {
    const p = [
      ...plays(2026, [['A', 'one', 5], ['B', 'two', 3]]),
      ...plays(2025, [['B', 'two', 50]]),
      { artist: 'C', track: 'skip', playedAt: at(2026, 3, 3), msPlayed: 5_000, source: 'deezer' as const },
    ];
    const agg = aggregatePlays(p, 2026);
    expect(agg.totalPlays).toBe(8);
    expect(agg.artists.map((a) => a.name)).toEqual(['A', 'B']);
    expect(agg.tracks[0].title).toBe('one');
    expect(agg.hours).toHaveLength(24);
    expect(agg.tracks[0].months.reduce((s, n) => s + n, 0)).toBe(5);
  });

  it('detects the first play of the year', () => {
    const p = plays(2026, [['A', 'late', 3]]);
    p.push({ artist: 'Z', track: 'first', playedAt: at(2026, 0, 1, 0), source: 'deezer' });
    const agg = aggregatePlays(p, 2026);
    expect(agg.firstPlay?.trackKey).toBe(trackKey('Z', 'first'));
  });
});

describe('buildWrapped', () => {
  const all = [...plays(2026, [['Alpha', 'Song A', 40], ['Beta', 'Song B', 10], ['Gamma', 'Song C', 5]]), ...plays(2025, [['Beta', 'Song B', 60]])];
  const { current, previous } = aggregateHistory(all, 2026);
  const meta: MetadataResponse = {
    tracks: {
      [trackKey('Alpha', 'Song A')]: { key: trackKey('Alpha', 'Song A'), durationMs: 180_000, releaseYear: 2012, artworkUrl: 'a.jpg', title: 'SONG A (Remastered)' },
      [trackKey('Beta', 'Song B')]: { key: trackKey('Beta', 'Song B'), durationMs: 240_000, releaseYear: 2013 },
      [trackKey('Gamma', 'Song C')]: { key: trackKey('Gamma', 'Song C'), durationMs: 200_000, releaseYear: 2011 },
    },
    artists: {
      [artistKey('Alpha')]: { key: artistKey('Alpha'), genres: ['indie pop', 'dream pop'], imageUrl: 'alpha.jpg', name: 'ALPHA' },
      [artistKey('Beta')]: { key: artistKey('Beta'), genres: ['indie pop'] },
    },
  };
  const w = buildWrapped(current, meta, { displayName: 'Ana', previousYears: previous });

  it('estimates minutes from durations', () => {
    expect(w.minutesListened).toBe(Math.round((40 * 180_000 + 10 * 240_000 + 5 * 200_000) / 60_000));
    expect(w.minutesTier).toBe(minutesTier(w.minutesListened));
  });

  it('keeps the source names and uses metadata only for media', () => {
    expect(w.topTracks[0].title).toBe('Song A');
    expect(w.topTracks[0].artworkUrl).toBe('a.jpg');
    expect(w.topArtists[0].name).toBe('Alpha');
    expect(w.topArtists[0].imageUrl).toBe('alpha.jpg');
  });

  it('ranks genres, builds cards, time machine and a listening age', () => {
    expect(w.topGenres[0].name).toBe('Indie Pop');
    expect(w.artistCards).toHaveLength(3);
    expect(w.artistCards[0].power).toBeGreaterThan(w.artistCards[2].power);
    expect(w.timeMachine.map((y) => y.year)).toEqual([2025]);
    expect(w.listeningAge?.eraStart).toBe(2010);
    expect(w.soundStatus.id).toBe('married');
  });

  it('requests metadata for top items', () => {
    const req = metadataRequestFor(current, previous);
    expect(req.tracks.map((t) => t.key)).toContain(trackKey('Alpha', 'Song A'));
    expect(req.artists.map((a) => a.key)).toContain(artistKey('Gamma'));
  });
});

describe('listeningAge', () => {
  it('returns undefined without release years', () => {
    expect(listeningAge(2026, [{ key: 'x', plays: 3 }], {})).toBeUndefined();
  });
});

describe('buildManualWrapped', () => {
  it('builds a declared wrapped from favorites', () => {
    const w = buildManualWrapped({
      year: 2026,
      hoursPerDay: 2,
      artists: [{ name: 'Alpha', genres: ['pop'] }, { name: 'Beta' }],
      tracks: [{ title: 'Song A', artist: 'Alpha', releaseYear: 2019 }],
    });
    expect(w.dataKind).toBe('declared');
    expect(w.topArtists.map((a) => a.name)).toEqual(['Alpha', 'Beta']);
    expect(w.minutesListened).toBeGreaterThan(40_000);
    expect(w.topGenres[0]?.name).toBe('Pop');
  });
});

describe('buildRankedWrapped (playlist mode)', () => {
  const input = {
    year: 2026,
    source: 'youtube-music' as const,
    playlistTitle: '2026 Recap',
    hoursPerDay: 2,
    tracks: [
      { title: 'Song 1', artist: 'Alpha', album: 'A1' },
      { title: 'Song 2', artist: 'Alpha', album: 'A1' },
      { title: 'Other', artist: 'Beta' },
      { title: 'Song 1', artist: 'ALPHA' }, // duplicate video of the same song
      { title: 'Song 3', artist: 'Alpha', album: 'A1' },
      { title: 'Solo', artist: 'Gamma' },
    ],
  };

  it('dedupes songs and ranks artists by position weight', () => {
    const w = buildRankedWrapped(input, {
      tracks: { [trackKey('Alpha', 'Song 1')]: { key: trackKey('Alpha', 'Song 1'), artworkUrl: 'cover.jpg', releaseYear: 2015 } },
      artists: { [artistKey('Alpha')]: { key: artistKey('Alpha'), genres: ['emo'], imageUrl: 'alpha.jpg' } },
    });
    expect(w.dataKind).toBe('ranked');
    expect(w.playlistTitle).toBe('2026 Recap');
    expect(w.totals.tracks).toBe(5);
    expect(w.topTracks.map((t) => t.title)).toEqual(['Song 1', 'Song 2', 'Other', 'Song 3', 'Solo']);
    expect(w.topTracks[0].artworkUrl).toBe('cover.jpg');
    expect(w.topArtists[0]).toMatchObject({ name: 'Alpha', imageUrl: 'alpha.jpg' });
    expect(w.topAlbums[0].title).toBe('A1');
    expect(w.topGenres[0].name).toBe('Emo');
    expect(w.artistCards[0].distinctTracks).toBe(3);
    expect(w.soundStatus.id).toBe('married');
    expect(w.minutesListened).toBe(Math.round(2 * 60 * 365 * 0.92));
  });

  it('requests metadata for every song and top artists', () => {
    const req = metadataRequestForRanked(input);
    expect(req.tracks).toHaveLength(5);
    expect(req.artists[0].key).toBe(artistKey('Alpha'));
  });
});

describe('listening places', () => {
  it('maps the retired laundromat to the midnight record player', () => {
    expect(normalizePlaceId('laundromat-3am')).toBe('midnight-vinyl');
    expect(normalizePlaceId('road-trip')).toBe('road-trip');
    expect(normalizePlaceId(undefined)).toBeUndefined();
  });

  it('indie / lo-fi taste lands in the midnight record player', () => {
    const place = listeningPlaceFromGenres([
      { rank: 1, name: 'Bedroom Pop', share: 0.4 },
      { rank: 2, name: 'Lo-Fi', share: 0.3 },
    ]);
    expect(place?.id).toBe('midnight-vinyl');
  });
});
