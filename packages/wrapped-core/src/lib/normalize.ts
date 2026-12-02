import type { AlbumKey, ArtistKey, TrackKey } from './types';

const FEAT_RE = /\s*[([]?\s*(feat\.?|ft\.?|featuring|con|with)\s+[^)\]]*[)\]]?\s*$/i;
const NOISE_RE =
  /\s*[([](official\s*(music\s*)?(video|audio|visualizer|lyric(s)?\s*video)|lyrics?|video\s*oficial|audio\s*oficial|letra|visualizer|hd|4k|explicit|clean)[)\]]\s*/gi;
const REMASTER_RE = /\s*[-–]\s*(\d{4}\s*)?remaster(ed)?(\s*\d{4})?(\s*version)?\s*$/i;
const REMASTER_PAREN_RE = /\s*[([](\d{4}\s*)?remaster(ed)?(\s*\d{4})?(\s*version)?[)\]]\s*/gi;

/** Collapse whitespace and trim, keep original casing (for display). */
export function cleanDisplay(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** Clean an artist name as it comes from sources like YouTube ("Artist - Topic", "ArtistVEVO"). */
export function cleanArtistName(value: string): string {
  return cleanDisplay(
    value
      .replace(/\s*-\s*topic\s*$/i, '')
      .replace(/vevo\s*$/i, '')
      .replace(/\s*\(official\)\s*$/i, ''),
  );
}

/** Clean a track title for display: removes "(Official Video)", "- Remastered 2011", etc. */
export function cleanTrackTitle(value: string): string {
  return cleanDisplay(
    value.replace(NOISE_RE, ' ').replace(REMASTER_PAREN_RE, ' ').replace(REMASTER_RE, ''),
  );
}

/** Lowercase, strip diacritics and punctuation noise, for keys only. */
export function normalizeKeyPart(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`´]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** "Bad Bunny, Jhay Cortez" / "A & B" / "A feat. B" -> primary artist "Bad Bunny". */
export function primaryArtist(value: string): string {
  const cleaned = cleanArtistName(value);
  const split = cleaned.split(/\s*(?:,|;|\s+feat\.?\s+|\s+ft\.?\s+|\s+featuring\s+|\s+x\s+|\s+&\s+)\s*/i);
  return split[0] && split[0].length > 0 ? split[0] : cleaned;
}

export function artistKey(artist: string): ArtistKey {
  return normalizeKeyPart(primaryArtist(artist));
}

export function trackKey(artist: string, title: string): TrackKey {
  const t = normalizeKeyPart(cleanTrackTitle(title).replace(FEAT_RE, ''));
  return `${artistKey(artist)}::${t}`;
}

export function albumKey(artist: string, album: string): AlbumKey {
  const a = normalizeKeyPart(
    album
      .replace(REMASTER_PAREN_RE, ' ')
      .replace(/\s*[([](deluxe|expanded|anniversary|special)[^)\]]*[)\]]\s*/gi, ' '),
  );
  return `${artistKey(artist)}::${a}`;
}
