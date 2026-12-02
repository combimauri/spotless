import { DeezerTrack, pickBestDeezerArtist, pickBestDeezerTrack, usableDeezerImage } from './deezer-match';

const t = (id: number, title: string, artist: string, extra: Partial<DeezerTrack> = {}): DeezerTrack => ({
  id,
  title,
  title_short: title,
  duration: 200,
  preview: `https://cdn/preview/${id}.mp3`,
  artist: { id: id * 10, name: artist },
  album: { id: id * 100, title: 'Album', cover_xl: `https://cdn/cover/${id}.jpg` },
  ...extra,
});

describe('pickBestDeezerTrack', () => {
  it('prefers the exact studio version over live/karaoke versions', () => {
    const best = pickBestDeezerTrack({ title: 'Tití Me Preguntó', artist: 'Bad Bunny' }, [
      t(1, 'Tití Me Preguntó (Karaoke Version)', 'Karaoke Hits'),
      t(2, 'Titi Me Pregunto (Live)', 'Bad Bunny'),
      t(3, 'Tití Me Preguntó', 'Bad Bunny'),
    ]);
    expect(best?.track.id).toBe(3);
    expect(best?.score).toBeGreaterThan(0.9);
  });

  it('matches through feat./remaster noise and artist credits', () => {
    const best = pickBestDeezerTrack({ title: 'Here Comes The Sun - Remastered 2009', artist: 'The Beatles' }, [
      t(5, 'Here Comes The Sun (2019 Mix)', 'The Beatles'),
      t(6, 'Here Comes The Sun (Remastered 2009)', 'The Beatles'),
    ]);
    expect(best).not.toBeNull();
    const feat = pickBestDeezerTrack({ title: 'Stay', artist: 'The Kid LAROI, Justin Bieber' }, [
      t(7, 'Stay (with Justin Bieber)', 'The Kid LAROI'),
    ]);
    expect(feat?.track.id).toBe(7);
  });

  it('rejects a different artist or song', () => {
    expect(
      pickBestDeezerTrack({ title: 'Yellow', artist: 'Coldplay' }, [t(8, 'Yellow Submarine', 'The Beatles'), t(9, 'Fix You', 'Coldplay')]),
    ).toBeNull();
    expect(pickBestDeezerTrack({ title: 'x', artist: 'y' }, [])).toBeNull();
  });
});

describe('pickBestDeezerArtist', () => {
  it('matches normalized names and uses fans to break ties', () => {
    const best = pickBestDeezerArtist('Beyonce', [
      { id: 1, name: 'Beyoncé Tribute Band', nb_fan: 10 },
      { id: 2, name: 'Beyoncé', nb_fan: 30_000_000 },
      { id: 3, name: 'BEYONCE', nb_fan: 12 },
    ]);
    expect(best?.id).toBe(2);
    expect(pickBestDeezerArtist('Radiohead', [{ id: 4, name: 'Muse' }])).toBeNull();
  });
});

describe('usableDeezerImage', () => {
  it('drops placeholder images', () => {
    expect(usableDeezerImage('https://e-cdns-images.dzcdn.net/images/artist//1000x1000-000000-80-0-0.jpg')).toBeUndefined();
    expect(usableDeezerImage('https://e-cdns-images.dzcdn.net/images/artist/abc/1000x1000.jpg')).toContain('/abc/');
  });
});
