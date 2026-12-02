import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8 } from 'fflate';
import { importFiles } from './import-files';
import { mapColumns } from './generic';

const fixture = (name: string) => new Uint8Array(readFileSync(join(__dirname, '__fixtures__', name)));

describe('generic importer', () => {
  it('reads Spotify Extended Streaming History (ts = end of play)', async () => {
    const result = await importFiles([{ name: 'Streaming_History_Audio_2023.json', data: fixture('Streaming_History_Audio_2023.json') }]);
    expect(result.plays).toEqual([
      {
        track: 'Ella Baila Sola',
        artist: 'Eslabon Armado',
        album: 'DESVELADO',
        playedAt: Date.parse('2023-06-01T20:00:00Z'),
        msPlayed: 180000,
        source: 'generic-csv',
      },
      {
        track: 'Calm Down',
        artist: 'Rema',
        album: 'Rave & Roses',
        playedAt: Date.parse('2023-06-01T20:03:55Z'),
        msPlayed: 5000,
        skipped: true,
        source: 'generic-csv',
      },
    ]);
  });

  it('reads Spotify account-data StreamingHistory (endTime UTC)', async () => {
    const result = await importFiles([{ name: 'StreamingHistory_music_0.json', data: fixture('StreamingHistory_music_0.json') }]);
    expect(result.plays[0]).toEqual({
      track: 'DESPECHÁ',
      artist: 'Rosalía',
      playedAt: Date.parse('2023-05-01T10:03:00Z') - 157000,
      msPlayed: 157000,
      source: 'generic-csv',
    });
  });

  it('maps arbitrary CSV headers: semicolons, quoted newlines, day-first dates, seconds', async () => {
    const csv = ['Fecha;Artista;Canción;Album;Seconds Played', '25/12/2022 21:00;"Los Ángeles Azules";"Nunca Es Suficiente";"De Plaza\nen Plaza";215', '03/01/2023 08:30;Shakira;Hips Don\'t Lie;Oral Fixation;'].join('\r\n');
    const result = await importFiles([{ name: 'my-history.csv', data: strToU8(csv) }]);
    expect(result.plays).toEqual([
      {
        track: 'Nunca Es Suficiente',
        artist: 'Los Ángeles Azules',
        album: 'De Plaza\nen Plaza',
        playedAt: new Date(2022, 11, 25, 21, 0).getTime(),
        msPlayed: 215000,
        source: 'generic-csv',
      },
      { track: "Hips Don't Lie", artist: 'Shakira', album: 'Oral Fixation', playedAt: new Date(2023, 0, 3, 8, 30).getTime(), source: 'generic-csv' },
    ]);
  });

  it('joins Amazon Music listening.csv with library.csv for artist names', async () => {
    const listening = [
      'timestamp,asin,title,artistAsin,consumptionDurationMs,terminationReason,trackLengthMs',
      '2023-04-01 18:00:00 UTC,B0TRACK1,Tusa,B0ART1,200000,trackFinished,200000',
      '2023-04-01 18:05:00 UTC,B0TRACK2,Provenza,B0ART2,10000,userSkippedForward,210000',
      '2023-04-01 18:06:00 UTC,B0TRACK3,Mystery,B0ART9,90000,trackFinished,210000',
      '2023-04-01 18:09:00 UTC,B0TRACK4,Broken,B0ART1,0,trackInitFailed,210000',
    ].join('\n');
    const library = ['asin,title,artistAsin,artistName,albumName', 'B0TRACK1,Tusa,B0ART1,KAROL G,Tusa', 'B0OTHER,Bichota,B0ART2,KAROL G,Bichota'].join('\n');
    const result = await importFiles([
      { name: 'listening.csv', data: strToU8(listening) },
      { name: 'library.csv', data: strToU8(library) },
    ]);
    expect(result.plays).toEqual([
      { track: 'Tusa', artist: 'KAROL G', album: 'Tusa', playedAt: Date.parse('2023-04-01T18:00:00Z'), msPlayed: 200000, source: 'generic-csv' },
      { track: 'Provenza', artist: 'KAROL G', playedAt: Date.parse('2023-04-01T18:05:00Z'), msPlayed: 10000, skipped: true, source: 'generic-csv' },
    ]);
    expect(result.warnings.some((w) => w.includes('Skipped 1 Amazon Music play'))).toBe(true);
  });

  it('does not map files without artist/track/time columns', () => {
    expect(mapColumns(['Title', 'Artist', 'Date Added To Library'])).toBeNull();
    expect(mapColumns(['artist', 'track', 'date'])).not.toBeNull();
  });
});
