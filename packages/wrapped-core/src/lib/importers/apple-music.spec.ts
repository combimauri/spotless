import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { importFiles } from './import-files';
import { splitDescription } from './apple-music';

const fixture = (name: string) => new Uint8Array(readFileSync(join(__dirname, '__fixtures__', name)));
const PA = 'Apple Music Play Activity.csv';
const DT = 'Apple Music - Play History Daily Tracks.csv';
const local = (y: number, m: number, d: number, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const utc = (iso: string) => Date.parse(iso);

describe('Apple Music importer', () => {
  it('reads Play Activity without artist names, resolving them from Daily Tracks', async () => {
    const result = await importFiles([
      { name: PA, data: fixture(PA) },
      { name: DT, data: fixture(DT) },
    ]);
    const apple = result.plays.filter((p) => p.source === 'apple-music');

    // Day A (2024-03-14): Play Activity, all artists resolved.
    const dayA = apple.filter((p) => p.playedAt >= utc('2024-03-14T11:00:00Z') && p.playedAt < utc('2024-03-14T15:00:00Z'));
    expect(dayA).toEqual([
      { track: 'Flowers', artist: 'Miley Cyrus', album: 'Endless Summer Vacation', playedAt: utc('2024-03-14T12:00:00Z'), msPlayed: 200000, source: 'apple-music' },
      // Pause split joined back into one listen; artist from a description with two " - ".
      { track: 'Here Comes the Sun - Remastered 2019', artist: 'The Beatles', album: 'Abbey Road (Remastered)', playedAt: utc('2024-03-14T13:00:00Z'), msPlayed: 185000, source: 'apple-music' },
      // Artist from Container Artist Name (played from the album).
      { track: 'Midnight Rain', artist: 'Taylor Swift', album: 'Midnights', playedAt: utc('2024-03-14T13:30:00Z'), msPlayed: 174000, source: 'apple-music' },
      { track: 'Flowers', artist: 'Miley Cyrus', album: 'Endless Summer Vacation', playedAt: utc('2024-03-14T14:00:00Z'), msPlayed: 15000, skipped: true, source: 'apple-music' },
    ]);
    expect(apple.some((p) => p.track === 'A Music Video')).toBe(false);

    // Day B (2024-03-15): half of Play Activity lacks artists -> Daily Tracks used for that day.
    const dayB = apple.filter((p) => p.playedAt >= local(2024, 3, 15) && p.playedAt < local(2024, 3, 16));
    expect(dayB.map((p) => [p.artist, p.track, p.playedAt])).toEqual(
      expect.arrayContaining([
        ['Miley Cyrus', 'Flowers', local(2024, 3, 15, 12, 30)],
        ['Other Artist', 'Other Song', local(2024, 3, 15, 9, 30)],
        ['Other Artist', 'Other Song', local(2024, 3, 15, 18, 30)],
      ]),
    );
    expect(dayB).toHaveLength(3);
    expect(dayB.find((p) => p.track === 'Other Song')?.msPlayed).toBe(200000);

    // Day C: unresolved Play Activity row with no daily data -> dropped with a warning.
    expect(apple.some((p) => p.track === 'Lonely Track' || p.track === 'Ghost Track')).toBe(false);
    expect(result.warnings).toContain('Skipped 1 Apple Music play without an artist name.');

    // Day D (2024-03-17): Daily Tracks only, expanded over 10:00-22:00 with ms split evenly.
    const dayD = apple.filter((p) => p.track === 'Tití Me Preguntó');
    expect(dayD.map((p) => p.playedAt)).toEqual([local(2024, 3, 17, 12), local(2024, 3, 17, 16), local(2024, 3, 17, 20)]);
    expect(dayD.map((p) => p.msPlayed)).toEqual([200000, 200000, 200000]);
    expect(dayD.map((p) => !!p.skipped)).toEqual([true, false, false]);
    expect(dayD[0].artist).toBe('Bad Bunny');

    expect(apple).toHaveLength(10);
    expect(result.detected).toEqual(
      expect.arrayContaining([
        { source: 'apple-music', fileName: PA, plays: 4 },
        { source: 'apple-music', fileName: DT, plays: 6 },
      ]),
    );
    expect(result.years).toEqual([2024]);
  });

  it('expands the nested Apple export zip (zip in zip)', async () => {
    const inner = zipSync({
      'Apple_Media_Services/Stores Activity/Apple Music Activity/Apple Music Play Activity.csv': fixture(PA),
      'Apple_Media_Services/Stores Activity/Apple Music Activity/Apple Music - Play History Daily Tracks.csv': fixture(DT),
      'Apple_Media_Services/Stores Activity/Apple Music Activity/Apple Music Library Tracks.json': strToU8(
        JSON.stringify([{ Title: 'Flowers', Artist: 'Miley Cyrus', Date: '2024-01-01' }]),
      ),
      'Apple_Media_Services/Other/photo.jpg': new Uint8Array([0xff, 0xd8, 0xff]),
    });
    const outer = zipSync({ 'Apple Media Services information/Apple_Media_Services.zip': inner, '__MACOSX/._junk': new Uint8Array([1]) });
    const result = await importFiles([{ name: 'privacy-export.zip', data: outer }]);
    expect(result.plays).toHaveLength(10);
    expect(result.detected.map((d) => d.fileName).sort()).toEqual([DT, PA]);
  });

  it('uses Artist Name when the export has it (older format) and needs no other file', async () => {
    const csv = [
      'Artist Name,Content Name,Album Name,Event Start Timestamp,Event End Timestamp,Play Duration Milliseconds,End Reason Type',
      'Soda Stereo,Persiana Americana,Signos,2019-07-01T18:00:00Z,2019-07-01T18:04:00Z,240000,NATURAL_END_OF_TRACK',
      'Soda Stereo,Signos,Signos,2019-07-01T18:05:00Z,2019-07-01T18:05:20Z,20000,TRACK_SKIPPED_FORWARDS',
    ].join('\n');
    const result = await importFiles([{ name: 'Apple Music Play Activity.csv', data: strToU8(csv) }]);
    expect(result.plays).toEqual([
      { track: 'Persiana Americana', artist: 'Soda Stereo', album: 'Signos', playedAt: utc('2019-07-01T18:00:00Z'), msPlayed: 240000, source: 'apple-music' },
      { track: 'Signos', artist: 'Soda Stereo', album: 'Signos', playedAt: utc('2019-07-01T18:05:00Z'), msPlayed: 20000, skipped: true, source: 'apple-music' },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it('keeps Daily Tracks rows of the same track/day/hour (e.g. two devices) as distinct plays', async () => {
    const csv = [
      'Date Played,Hours,Play Duration Milliseconds,Play Count,Source Type,Track Description',
      '20240101,9,180000,1,IPHONE,Shakira - Antología',
      '20240101,9,180000,1,MAC,Shakira - Antología',
    ].join('\n');
    const result = await importFiles([{ name: DT, data: strToU8(csv) }]);
    expect(result.plays.map((p) => p.playedAt)).toEqual([local(2024, 1, 1, 9, 30), local(2024, 1, 1, 9, 30) + 1000]);
    expect(result.warnings).toEqual(['Apple Music: only daily summaries were found, so play times are approximate.']);
  });

  it('splits "Artist - Title" preferring titles known from Play Activity', () => {
    expect(splitDescription('A - B - C')).toEqual(['A', 'B - C']);
    expect(splitDescription('A - B - C', new Set(['c']))).toEqual(['A - B', 'C']);
    expect(splitDescription('No separator')).toBeNull();
  });
});
