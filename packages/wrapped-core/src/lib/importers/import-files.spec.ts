import { strToU8, zipSync } from 'fflate';
import { importFiles } from './import-files';
import { parseTimestamp } from './time';

describe('importFiles', () => {
  const csv = ['artist,track,album,played_at', 'Gustavo Cerati,Crimen,Ahí Vamos,2022-08-01T20:00:00Z', 'Gustavo Cerati,Puente,Bocanada,2023-08-01T20:00:00Z'].join('\n');

  it('dedupes identical plays across files and archives, and reports progress', async () => {
    const progress: string[] = [];
    const result = await importFiles(
      [
        { name: 'history.csv', data: strToU8(csv) },
        { name: 'backup.zip', data: zipSync({ 'old/history-copy.csv': strToU8(csv.replace('Crimen', 'CRIMEN ')) }) },
        { name: 'notes.txt', data: strToU8('just some notes') },
      ],
      (p) => progress.push(`${p.file} ${p.done}/${p.total}`),
    );
    expect(result.plays).toHaveLength(2);
    expect(result.plays.map((p) => p.track)).toEqual(['Crimen', 'Puente']);
    expect(result.years).toEqual([2023, 2022]);
    expect(result.detected).toEqual([
      { source: 'generic-csv', fileName: 'history.csv', plays: 2 },
      { source: 'generic-csv', fileName: 'history-copy.csv', plays: 2 },
    ]);
    expect(result.warnings).toEqual(['notes.txt: not recognized as a listening history file.', '2 duplicate plays removed.']);
    expect(progress).toEqual(['history.csv 1/3', 'history-copy.csv 2/3', 'notes.txt 3/3']);
  });

  it('warns on damaged archives and empty results', async () => {
    const result = await importFiles([{ name: 'broken.zip', data: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]) }]);
    expect(result.plays).toEqual([]);
    expect(result.warnings).toEqual([
      '"broken.zip" could not be opened as a zip archive (it may be damaged or encrypted).',
      'No listening history was found in the selected files.',
    ]);
  });
});

describe('parseTimestamp', () => {
  it.each([
    ['2024-03-14T09:00:00.123Z', Date.UTC(2024, 2, 14, 9, 0, 0, 123)],
    ['2024-03-14 09:00:00 UTC', Date.UTC(2024, 2, 14, 9)],
    ['2024-03-14T09:00:00+01:00', Date.UTC(2024, 2, 14, 8)],
    ['1710406800', Date.UTC(2024, 2, 14, 9)],
    ['1710406800000', Date.UTC(2024, 2, 14, 9)],
    ['Jan 5, 2024, 10:15:32 PM CET', Date.UTC(2024, 0, 5, 21, 15, 32)],
    ['5 janv. 2024, 22:15:32 UTC+1', Date.UTC(2024, 0, 5, 21, 15, 32)],
    ['5 de jan. de 2024 22:15:32 BRT', Date.UTC(2024, 0, 6, 1, 15, 32)],
    ['05.01.2024, 22:15:32 MEZ', Date.UTC(2024, 0, 5, 21, 15, 32)],
    ['31 Jan 2021, 12:34', Date.UTC(2021, 0, 31, 12, 34)],
  ])('parses %s', (input, expected) => {
    expect(parseTimestamp(input, { zoneless: 'utc' })).toBe(expected);
  });

  it('reads zone-less values as local time by default and handles month-first dates', () => {
    expect(parseTimestamp('2024-03-14 09:00')).toBe(new Date(2024, 2, 14, 9).getTime());
    expect(parseTimestamp('20240314')).toBe(new Date(2024, 2, 14).getTime());
    expect(parseTimestamp('03/14/2024 9:00 PM')).toBe(new Date(2024, 2, 14, 21).getTime());
    expect(parseTimestamp('04/03/2024', { dayFirst: false })).toBe(new Date(2024, 3, 3).getTime());
    expect(parseTimestamp('not a date')).toBeNull();
    expect(parseTimestamp('2024-02-30')).toBeNull();
  });
});
