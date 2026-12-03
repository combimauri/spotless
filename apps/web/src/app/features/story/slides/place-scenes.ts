import type { ListeningPlaceId } from '@spotless/wrapped-core';

/**
 * "Your listening place" scenes: one free-licensed photo per place (self-hosted under
 * /places), the spots where your songs hide, and light effects drawn on top so the
 * place feels alive. Positions are % of the photo (x from the left, y from the top).
 *
 * Every photo is CC0, public domain or CC BY; CC BY ones are credited in the slide.
 */

/** Effects layered over the photo. Sizes are % of the photo's width. */
export type SceneEffect =
  /** Soft light that breathes / flickers (lamps, fire, sun). */
  | { kind: 'glow'; x: number; y: number; size: number; color: string; flicker?: boolean }
  /** Rain streaks over a rectangle (or the whole photo when no box is given). */
  | { kind: 'rain'; box?: [x1: number, y1: number, x2: number, y2: number] }
  /** Dust motes floating in the light. */
  | { kind: 'dust'; count?: number }
  /** Embers rising from a point (bonfire). */
  | { kind: 'embers'; x: number; y: number }
  /** Steam curling up from a point (coffee, kettle). */
  | { kind: 'steam'; x: number; y: number }
  /** Small lights that twinkle (string lights, city lights). */
  | { kind: 'twinkle'; points: [number, number][] }
  /** Stage light beams swaying from the top. */
  | { kind: 'beams'; color: string }
  /** A slow band of light crossing the room (morning sun). */
  | { kind: 'sweep' };

export interface PlaceScene {
  src: string;
  /** Photo width / height. */
  ratio: number;
  /** Where your songs hide, best spot first. */
  spots: { x: number; y: number }[];
  /** Horizontal % the view starts centred on (one spot should be in sight). */
  focus: number;
  effects: SceneEffect[];
  /** Gentle sway of the whole photo (car on the road, plane in the air). */
  sway?: boolean;
  credit: { author: string; license: string; url: string };
}

const WARM = 'rgb(255 196 120)';
const COOL = 'rgb(190 220 255)';

export const PLACE_SCENES: Record<ListeningPlaceId, PlaceScene> = {
  'midnight-vinyl': {
    src: '/places/midnight-vinyl.jpg',
    ratio: 1807 / 1200,
    spots: [{ x: 62, y: 84 }, { x: 30, y: 34 }, { x: 39, y: 72 }, { x: 77, y: 70 }],
    focus: 55,
    effects: [
      { kind: 'glow', x: 22, y: 26, size: 34, color: WARM, flicker: true },
      { kind: 'glow', x: 39, y: 73, size: 12, color: WARM, flicker: true },
      { kind: 'glow', x: 76, y: 71, size: 12, color: WARM, flicker: true },
      { kind: 'dust', count: 16 },
    ],
    credit: { author: 'rawpixel', license: 'CC0', url: 'https://www.rawpixel.com/image/5962904/free-public-domain-cc0-photo' },
  },
  'rainy-cabin': {
    src: '/places/rainy-cabin.jpg',
    ratio: 1800 / 1200,
    spots: [{ x: 55, y: 70 }, { x: 89, y: 42 }, { x: 74, y: 66 }, { x: 24, y: 47 }],
    focus: 55,
    effects: [
      { kind: 'rain', box: [83, 11, 98, 74] },
      { kind: 'rain', box: [20, 31, 29, 63] },
      { kind: 'glow', x: 74, y: 66, size: 10, color: WARM, flicker: true },
      { kind: 'dust', count: 12 },
    ],
    credit: { author: 'Daderot', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Interior_view_-_Swedish_Log_Cabin_-_Zilker_Botanical_Garden_-_Austin,_Texas_-_DSC08809.jpg' },
  },
  'kitchen-dance': {
    src: '/places/kitchen-dance.jpg',
    ratio: 1600 / 1200,
    spots: [{ x: 55, y: 60 }, { x: 29, y: 56 }, { x: 52, y: 40 }, { x: 78, y: 35 }],
    focus: 50,
    effects: [
      { kind: 'steam', x: 28, y: 52 },
      { kind: 'glow', x: 52, y: 40, size: 22, color: COOL },
      { kind: 'glow', x: 50, y: 30, size: 10, color: WARM, flicker: true },
      { kind: 'dust', count: 10 },
    ],
    credit: { author: 'Infrogmation of New Orleans', license: 'CC BY 2.0', url: 'https://commons.wikimedia.org/wiki/File:Mid-1920s_House,_Downtown_Fort_Lauderdale_Florida,_January_2018_-_Interior_-_Kitchen_02.jpg' },
  },
  'night-taxi': {
    src: '/places/night-taxi.jpg',
    ratio: 2631 / 1200,
    spots: [{ x: 74, y: 40 }, { x: 48, y: 63 }, { x: 23, y: 36 }, { x: 52, y: 32 }],
    focus: 62,
    effects: [
      { kind: 'rain' },
      { kind: 'glow', x: 23, y: 25, size: 12, color: 'rgb(255 90 70)', flicker: true },
      { kind: 'glow', x: 50, y: 14, size: 12, color: 'rgb(200 130 255)', flicker: true },
      { kind: 'twinkle', points: [[41, 13], [46, 21], [55, 18], [60, 15], [66, 22], [72, 14]] },
    ],
    credit: { author: 'Owen Byrne', license: 'CC BY 2.0', url: 'https://commons.wikimedia.org/wiki/File:Downpour_in_New_York.jpg' },
  },
  'rooftop-sunset': {
    src: '/places/rooftop-sunset.jpg',
    ratio: 1800 / 1200,
    spots: [{ x: 34, y: 45 }, { x: 86, y: 38 }, { x: 62, y: 48 }, { x: 25, y: 75 }],
    focus: 45,
    effects: [
      { kind: 'glow', x: 86, y: 41, size: 30, color: 'rgb(255 140 90)' },
      { kind: 'glow', x: 40, y: 43, size: 16, color: WARM },
      { kind: 'sweep' },
    ],
    credit: { author: 'ESO/P. Horálek', license: 'CC BY 4.0', url: 'https://commons.wikimedia.org/wiki/File:A_Supernova_sunset_(upr_IMG_5600-CC).jpg' },
  },
  'basement-show': {
    src: '/places/basement-show.jpg',
    ratio: 1600 / 1200,
    spots: [{ x: 40, y: 72 }, { x: 11, y: 57 }, { x: 67, y: 63 }, { x: 57, y: 40 }],
    focus: 45,
    effects: [
      { kind: 'glow', x: 45, y: 45, size: 40, color: 'rgb(255 150 90)', flicker: true },
      { kind: 'twinkle', points: [[13, 3], [22, 4], [36, 5], [48, 3], [56, 9], [63, 4], [75, 6], [82, 3], [90, 8], [95, 12]] },
      { kind: 'dust', count: 14 },
    ],
    credit: { author: 'Candycaneman', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:LAKE_playing_at_The_Hideout_in_Chicago,_Illinois,_USA_(2025-04-20).jpg' },
  },
  'beach-bonfire': {
    src: '/places/beach-bonfire.jpg',
    ratio: 1599 / 1200,
    spots: [{ x: 40, y: 62 }, { x: 21, y: 45 }, { x: 88, y: 50 }, { x: 30, y: 86 }],
    focus: 45,
    effects: [
      { kind: 'glow', x: 62, y: 55, size: 46, color: 'rgb(255 120 40)', flicker: true },
      { kind: 'embers', x: 62, y: 40 },
    ],
    credit: { author: 'Gary Houston', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:New-Years-Eve-Burnie-Bonfire-20151231-003.jpg' },
  },
  'long-haul-flight': {
    src: '/places/long-haul-flight.jpg',
    ratio: 1600 / 1200,
    spots: [{ x: 52, y: 76 }, { x: 88, y: 55 }, { x: 25, y: 40 }, { x: 63, y: 60 }],
    focus: 52,
    sway: true,
    effects: [
      { kind: 'glow', x: 45, y: 25, size: 40, color: 'rgb(150 120 255)' },
      { kind: 'glow', x: 52, y: 78, size: 14, color: COOL, flicker: true },
      { kind: 'glow', x: 90, y: 40, size: 20, color: 'rgb(255 130 110)' },
    ],
    credit: { author: '4300streetcar', license: 'CC BY 4.0', url: 'https://commons.wikimedia.org/wiki/File:Delta_Air_Lines_Boeing_767-300ER_N194DN_economy_cabin_internior_May_2025.jpg' },
  },
  'gym-6am': {
    src: '/places/gym-6am.jpg',
    ratio: 1709 / 1200,
    spots: [{ x: 65, y: 47 }, { x: 49, y: 42 }, { x: 13, y: 48 }, { x: 89, y: 44 }],
    focus: 50,
    effects: [
      { kind: 'sweep' },
      { kind: 'glow', x: 91, y: 38, size: 10, color: WARM },
      { kind: 'dust', count: 14 },
    ],
    credit: { author: 'rawpixel', license: 'CC0', url: 'https://www.rawpixel.com/image/5964869/hotel-fitness' },
  },
  'festival-front-row': {
    src: '/places/festival-front-row.jpg',
    ratio: 1804 / 1200,
    spots: [{ x: 34, y: 55 }, { x: 78, y: 43 }, { x: 15, y: 45 }, { x: 90, y: 56 }],
    focus: 50,
    effects: [
      { kind: 'beams', color: 'rgb(220 235 255)' },
      { kind: 'glow', x: 93, y: 56, size: 14, color: COOL, flicker: true },
      { kind: 'glow', x: 44, y: 46, size: 18, color: COOL, flicker: true },
    ],
    credit: { author: 'Shixart1985', license: 'CC BY 2.0', url: 'https://commons.wikimedia.org/wiki/File:Live_rock_band_performance_at_outdoor_music_festival_with_vibrant_lights_and_energetic_crowd.jpg' },
  },
  'library-corner': {
    src: '/places/library-corner.jpg',
    ratio: 1800 / 1200,
    spots: [{ x: 72, y: 73 }, { x: 60, y: 60 }, { x: 35, y: 55 }, { x: 88, y: 50 }],
    focus: 55,
    effects: [
      { kind: 'twinkle', points: [[24, 8], [26, 11], [39, 19], [51, 24], [55, 25], [64, 25], [68, 24], [79, 23], [84, 21], [96, 17]] },
      { kind: 'glow', x: 59, y: 18, size: 22, color: COOL },
      { kind: 'dust', count: 20 },
    ],
    credit: { author: 'Michael D Beckwith', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:The_John_Rylands_Library_Reading_Room_Enclosure.jpg' },
  },
  'road-trip': {
    src: '/places/road-trip.jpg',
    ratio: 1799 / 1200,
    spots: [{ x: 52, y: 60 }, { x: 38, y: 45 }, { x: 72, y: 40 }, { x: 70, y: 88 }],
    focus: 50,
    sway: true,
    effects: [
      { kind: 'glow', x: 39, y: 52, size: 30, color: 'rgb(255 190 110)' },
      { kind: 'dust', count: 10 },
    ],
    credit: { author: 'Sergeant Matt Hecht', license: 'CC0', url: 'https://www.rawpixel.com/image/8708794/photo-image-public-domain-car' },
  },
};
