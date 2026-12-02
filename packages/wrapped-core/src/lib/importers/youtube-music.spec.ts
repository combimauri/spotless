import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { importFiles } from './import-files';
import { detectAffix, parseYouTubeHtml, parseYouTubeJson, stripAffix } from './youtube-music';

const entry = (title: string, artist: string | null, time: string, header = 'YouTube Music') => ({
  header,
  title,
  titleUrl: `https://${header === 'YouTube Music' ? 'music' : 'www'}.youtube.com/watch?v=${encodeURIComponent(title).slice(0, 11)}`,
  ...(artist ? { subtitles: [{ name: artist, url: 'https://www.youtube.com/channel/UCxyz' }] } : {}),
  time,
  products: ['YouTube'],
  activityControls: ['YouTube watch history'],
});

describe('YouTube Music importer', () => {
  it.each([
    ['en', 'Watched ', ''],
    ['es', 'Has visto ', ''],
    ['es-419', 'Viste ', ''],
    ['fr', 'Vous avez regardé ', ''],
    ['fr (short)', 'A regardé ', ''],
    ['pt', 'Assistiu a ', ''],
    ['it', 'Hai guardato ', ''],
    ['de (prefix)', 'Angesehen: ', ''],
    ['de (suffix)', '', ' angesehen'],
    ['ja', '', ' を視聴しました'],
  ])('strips the localized "watched" verb (%s)', (_locale, prefix, suffix) => {
    const json = [
      entry(`${prefix}Ojitos Lindos${suffix}`, 'Bad Bunny - Topic', '2024-02-01T10:00:00.000Z'),
      entry(`${prefix}Watched The Throne${suffix}`, 'Some Band - Topic', '2024-02-01T10:05:00.000Z'),
    ];
    const { plays } = parseYouTubeJson(json);
    expect(plays.map((p) => p.track)).toEqual(['Ojitos Lindos', 'Watched The Throne']);
    expect(plays[0].artist).toBe('Bad Bunny');
  });

  it('learns an unknown locale prefix from the data', () => {
    const titles = ['Ogledano: Song One', 'Ogledano: Another Song', 'Ogledano: Third', 'Ogledano: Fourth Track', 'Ogledano: Fifth'];
    const affix = detectAffix(titles);
    expect(affix.prefix).toBe('Ogledano: ');
    expect(stripAffix(titles[1], affix)).toBe('Another Song');
  });

  it('keeps only YouTube Music entries, skips removed videos and parses through importFiles', async () => {
    const json = [
      entry('Watched Flowers', 'Miley Cyrus - Topic', '2023-03-01T08:00:00.000Z'),
      entry('Watched Flowers', 'MileyCyrusVEVO', '2023-03-01T09:00:00.123Z'),
      entry('Watched How to fix a bike', 'Bike Channel', '2023-03-01T10:00:00.000Z', 'YouTube'),
      entry('Watched https://www.youtube.com/watch?v=deleted0000', null, '2023-03-02T10:00:00.000Z'),
      { header: 'YouTube Music', title: 'Watched a video that has been removed', time: '2023-03-03T10:00:00.000Z', products: ['YouTube'] },
      { header: 'YouTube Music', title: 'Searched for bad bunny', titleUrl: 'https://music.youtube.com/search?q=bad+bunny', time: '2023-03-03T10:00:00.000Z', products: ['YouTube'] },
    ];
    // Takeout zip with a localized folder name and a localized file name.
    const zip = zipSync({
      'Takeout/YouTube y YouTube Music/historial/historial-de-reproducciones.json': strToU8(JSON.stringify(json)),
      'Takeout/YouTube y YouTube Music/historial/historial-de-busqueda.json': strToU8('[]'),
      'Takeout/YouTube y YouTube Music/videos/video.mp4': new Uint8Array(64),
    });
    const result = await importFiles([{ name: 'takeout-20240101.zip', data: zip }]);
    expect(result.plays).toEqual([
      { track: 'Flowers', artist: 'Miley Cyrus', playedAt: Date.parse('2023-03-01T08:00:00.000Z'), source: 'youtube-music' },
      { track: 'Flowers', artist: 'MileyCyrus', playedAt: Date.parse('2023-03-01T09:00:00.123Z'), source: 'youtube-music' },
    ]);
    expect(result.detected).toEqual([{ source: 'youtube-music', fileName: 'historial-de-reproducciones.json', plays: 2 }]);
    expect(result.warnings).toContain('historial-de-reproducciones.json: Skipped 2 YouTube Music entries (removed or unavailable videos).');
  });

  it('parses watch-history.html without DOMParser', () => {
    const html = readFileSync(join(__dirname, '__fixtures__', 'watch-history.html'), 'utf8');
    const { plays, warnings } = parseYouTubeHtml(html);
    expect(plays).toEqual([
      { track: "Rock & Roll Ain't Noise Pollution", artist: 'AC/DC', playedAt: Date.parse('2024-01-05T22:15:32Z'), source: 'youtube-music' },
      { track: 'Me Porto Bonito', artist: 'Bad Bunny', playedAt: Date.parse('2024-01-06T18:05:00Z'), source: 'youtube-music' },
    ]);
    expect(warnings).toEqual(['Skipped 1 YouTube Music entry (removed or unavailable videos).']);
  });
});
