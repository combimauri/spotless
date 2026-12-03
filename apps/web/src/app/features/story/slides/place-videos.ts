import type { ListeningPlaceId } from '@spotless/wrapped-core';

/**
 * Video loops for "Your listening place", self-hosted under /places.
 * Source: Mixkit (mixkit.co), each clip checked on its page to be under the
 * "Mixkit Stock Video Free License" (commercial use, no attribution required).
 * Places without an entry fall back to the animated background.
 */
export interface PlaceVideo {
  src: string;
  poster: string;
  /** Mixkit clip id, for credits/traceability. */
  mixkitId: number;
}

const v = (place: ListeningPlaceId, mixkitId: number): PlaceVideo => ({
  src: `/places/${place}.mp4`,
  poster: `/places/${place}.jpg`,
  mixkitId,
});

export const PLACE_VIDEOS: Partial<Record<ListeningPlaceId, PlaceVideo>> = {
  'night-taxi': v('night-taxi', 4332),
  'rooftop-sunset': v('rooftop-sunset', 3516),
  'basement-show': v('basement-show', 472),
  'beach-bonfire': v('beach-bonfire', 4555),
  'long-haul-flight': v('long-haul-flight', 4368),
  // 'laundromat-3am': no Free-licensed laundromat clip on Mixkit yet → animated background
  'kitchen-dance': v('kitchen-dance', 4565),
  'gym-6am': v('gym-6am', 52088),
  'rainy-cabin': v('rainy-cabin', 2846),
  'festival-front-row': v('festival-front-row', 4186),
  'library-corner': v('library-corner', 21595),
  'road-trip': v('road-trip', 49701),
};
