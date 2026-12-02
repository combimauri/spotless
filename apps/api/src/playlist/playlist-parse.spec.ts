import { DeezerTrack } from '../metadata/deezer-match';
import {
  clockToMs,
  guessArtistTitle,
  parseApplePlaylist,
  parsePlaylistUrl,
  parseYoutubePlaylist,
  stripNoise,
  yearFromTitle,
} from './playlist-parse';
import { pickLooseMatch } from './playlist.service';

describe('parsePlaylistUrl', () => {
  it('accepts YouTube Music / YouTube links and drops tracking params', () => {
    expect(parsePlaylistUrl('https://music.youtube.com/playlist?list=LRYRabcdefghij123&si=x&drli=1')).toEqual({
      provider: 'youtube',
      id: 'LRYRabcdefghij123',
      url: 'https://www.youtube.com/playlist?list=LRYRabcdefghij123',
    });
    expect(parsePlaylistUrl('https://www.youtube.com/watch?v=abc&list=PL1234567890ab')?.id).toBe('PL1234567890ab');
  });

  it('accepts Apple Music and Deezer links', () => {
    expect(parsePlaylistUrl('https://music.apple.com/us/playlist/replay-2026/pl.rp-abc123')).toMatchObject({ provider: 'apple', id: 'pl.rp-abc123' });
    expect(parsePlaylistUrl('https://www.deezer.com/es/playlist/908622995')).toMatchObject({ provider: 'deezer', id: '908622995' });
    expect(parsePlaylistUrl('https://link.deezer.com/s/31xyz')).toMatchObject({ provider: 'deezer', id: '' });
  });

  it('rejects anything else', () => {
    expect(parsePlaylistUrl('https://example.com/playlist?list=PL1234567890')).toBeNull();
    expect(parsePlaylistUrl('not a url')).toBeNull();
    expect(parsePlaylistUrl('javascript:alert(1)')).toBeNull();
  });
});

describe('helpers', () => {
  it('reads the year from playlist titles', () => {
    expect(yearFromTitle('2026 Recap', 2026)).toBe(2026);
    expect(yearFromTitle('Replay 2025', 2026)).toBe(2025);
    expect(yearFromTitle('Favoritas', 2026)).toBe(2026);
  });
  it('parses clock durations', () => {
    expect(clockToMs('2:38')).toBe(158_000);
    expect(clockToMs('1:02:03')).toBe(3_723_000);
    expect(clockToMs('x')).toBeUndefined();
  });
});

describe('guessArtistTitle', () => {
  it('splits "Artist - Song (Official Video)"', () => {
    expect(guessArtistTitle('Harry Styles - Aperture (Official Video)', 'Harry Styles')).toMatchObject({ artist: 'Harry Styles', title: 'Aperture' });
  });
  it('removes a repeated artist prefix', () => {
    expect(guessArtistTitle('The Beatles - The Beatles - Hey Jude (Official Music Video) [Remastered 2015]', 'The Beatles')).toMatchObject({
      artist: 'The Beatles',
      title: 'Hey Jude',
    });
  });
  it('uses the channel for plain titles and flags labels as not confident', () => {
    expect(guessArtistTitle('Welcome to the Black Parade', 'My Chemical Romance')).toMatchObject({
      artist: 'My Chemical Romance',
      confident: true,
    });
    expect(guessArtistTitle('You Get What You Give', 'New Radicals - Topic').artist).toBe('New Radicals');
    expect(guessArtistTitle('Some Song', 'Big Label Records').confident).toBe(false);
  });
  it('handles "Song by Artist" and quoted titles from aggregator channels', () => {
    expect(guessArtistTitle('Up by Sing Street', 'Theatre 14')).toMatchObject({ title: 'Up', artist: 'Sing Street' });
    expect(guessArtistTitle('Foo Fighters ft. Shane Hawkins Perform "My Hero"', 'MTV')).toMatchObject({ title: 'My Hero', artist: 'Foo Fighters' });
  });
  it('strips noise in several languages', () => {
    expect(stripNoise('Lila Alelí (Video Oficial)')).toBe('Lila Alelí');
    expect(stripNoise('Gil (Visualizer)')).toBe('Gil');
    expect(stripNoise('Teenagers [Official Music Video] [4K]')).toBe('Teenagers');
  });
});

describe('parseYoutubePlaylist', () => {
  const lockup = (index: number, title: string, channel: string, clock: string) => ({
    lockupViewModel: {
      contentId: `vid${index}`,
      contentImage: { thumbnailViewModel: { overlays: [{ thumbnailBottomOverlayViewModel: { badges: [{ thumbnailBadgeViewModel: { text: clock } }] } }] } },
      metadata: {
        lockupMetadataViewModel: {
          title: { content: title },
          metadata: { contentMetadataViewModel: { metadataRows: [{ metadataParts: [{ text: { content: channel } }] }] } },
        },
      },
      rendererContext: { commandContext: { onTap: { innertubeCommand: { commandMetadata: { webCommandMetadata: { url: `/watch?v=vid${index}&list=LR&index=${index}` } } } } } },
    },
  });

  it('reads title, ordered items, channels and durations (current layout)', () => {
    const data = {
      microformat: { microformatDataRenderer: { title: '2026 Recap', description: 'desc' } },
      contents: [lockup(2, 'Harry Styles - Aperture (Official Video)', 'Harry Styles', '4:12'), lockup(1, 'STAY', 'The Kid LAROI.', '2:38')],
    };
    const res = parseYoutubePlaylist(data);
    expect(res.title).toBe('2026 Recap');
    expect(res.items.map((i) => i.rawTitle)).toEqual(['STAY', 'Harry Styles - Aperture (Official Video)']);
    expect(res.items[0]).toMatchObject({ rank: 1, channel: 'The Kid LAROI', durationMs: 158_000 });
  });

  it('supports the legacy playlistVideoRenderer layout', () => {
    const data = {
      contents: [
        { playlistVideoRenderer: { videoId: 'a', index: { simpleText: '1' }, title: { runs: [{ text: 'Song' }] }, shortBylineText: { runs: [{ text: 'Artist' }] }, lengthSeconds: '200' } },
      ],
    };
    expect(parseYoutubePlaylist(data).items[0]).toMatchObject({ rank: 1, rawTitle: 'Song', channel: 'Artist', durationMs: 200_000 });
  });
});

describe('parseApplePlaylist', () => {
  it('reads tracks from serialized-server-data', () => {
    const json = {
      data: [
        {
          title: 'Replay 2026',
          description: 'Your top songs',
          items: [
            { id: 'track-lockup - pl.x - 1', title: 'Song A', artistName: 'Artist A', duration: 200000, artwork: { dictionary: { url: 'https://img/{w}x{h}bb.{f}' } } },
            { id: 'track-lockup - pl.x - 2', title: 'Song B', artistName: 'Artist B', duration: 180000 },
          ],
        },
      ],
    };
    const html = `<html><script type="application/json" id="serialized-server-data">${JSON.stringify(json)}</script></html>`;
    const res = parseApplePlaylist(html);
    expect(res.title).toBe('Replay 2026');
    expect(res.items).toHaveLength(2);
    expect(res.items[0]).toMatchObject({ rank: 1, clean: { title: 'Song A', artist: 'Artist A' }, thumbnailUrl: 'https://img/600x600bb.jpg' });
  });
});

describe('pickLooseMatch', () => {
  const t = (title: string, artist: string): DeezerTrack => ({ id: 1, title, artist: { id: 1, name: artist }, album: { id: 1, title: 'x' } });
  it('accepts results whose title and artist appear in the video text', () => {
    expect(pickLooseMatch('Across the Universe (Radio Edit) fionaapple', { title: 'Across the Universe', artist: 'fionaapple' }, [
      t('Across The Universe', 'Fiona Apple'),
    ])?.artist.name).toBe('Fiona Apple');
  });
  it('rejects unrelated results', () => {
    expect(pickLooseMatch('Some Song Some Channel', { title: 'Some Song', artist: 'Some Channel' }, [t('Other', 'Somebody')])).toBeNull();
  });
});
