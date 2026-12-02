import * as XLSX from 'xlsx';
import { zipSync } from 'fflate';
import { importFiles } from './import-files';

function workbook(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

const HEADER = ['Song Title', 'Artist', 'ISRC', 'Album Title', 'IP Address', 'Listening Time', 'Platform Name', 'Platform Model', 'Date'];

describe('Deezer importer', () => {
  it('finds the listening history sheet by headers and maps rows', async () => {
    const data = workbook({
      '1_identity': [['Field', 'Value'], ['Country', 'FR']],
      // Deliberately renamed sheet: detection must not rely on "10_listeningHistory".
      'Sheet 7': [
        HEADER,
        ["Dis-moi que tu m'aimes", 'Ninho', 'FRZ111600556', 'M.I.L.S', '198.51.100.23', '199', 'electron', '', '2024-05-28 23:41:54'],
        ['On A Train', 'Yuksek', 'FR8Q11100009', 'On A Train EP', '203.0.113.7', '-1', 'None', 'None', '2024-06-14 20:41:29'],
        ['Real Date Cell', 'Someone', 'None', 'None', '', 30, 'ios', '', new Date(2024, 6, 1, 8, 15, 0)],
      ],
    });
    const result = await importFiles([{ name: 'deezer-data_1234567890.xlsx', data }]);
    expect(result.plays).toEqual([
      {
        track: "Dis-moi que tu m'aimes",
        artist: 'Ninho',
        album: 'M.I.L.S',
        isrc: 'FRZ111600556',
        msPlayed: 199_000,
        playedAt: new Date(2024, 4, 28, 23, 41, 54).getTime(),
        source: 'deezer',
      },
      // -1 means "not recorded": msPlayed stays undefined.
      { track: 'On A Train', artist: 'Yuksek', album: 'On A Train EP', isrc: 'FR8Q11100009', playedAt: new Date(2024, 5, 14, 20, 41, 29).getTime(), source: 'deezer' },
      { track: 'Real Date Cell', artist: 'Someone', msPlayed: 30_000, playedAt: new Date(2024, 6, 1, 8, 15, 0).getTime(), source: 'deezer' },
    ]);
    expect(result.detected).toEqual([{ source: 'deezer', fileName: 'deezer-data_1234567890.xlsx', plays: 3 }]);
  });

  it('supports French headers and a workbook inside a zip', async () => {
    const data = workbook({
      '10_listeningHistory': [
        ['Titre', 'Artiste', 'ISRC', "Titre de l'album", 'Adresse IP', "Temps d'écoute", 'Plateforme', 'Modèle', "Date d'écoute"],
        ['Alors on danse', 'Stromae', 'BE6F50900001', 'Cheese', '', '210', 'android', '', '2023-01-02 10:00:00'],
      ],
    });
    const result = await importFiles([{ name: 'deezer.zip', data: zipSync({ 'export/deezer-data.xlsx': data }) }]);
    expect(result.plays).toHaveLength(1);
    expect(result.plays[0]).toMatchObject({ track: 'Alors on danse', artist: 'Stromae', msPlayed: 210_000, source: 'deezer' });
  });
});
