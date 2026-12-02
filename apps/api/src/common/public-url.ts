import type { ConfigService } from '@nestjs/config';

export function publicUrl(config: ConfigService): string {
  return (config.get<string>('PUBLIC_URL') || `http://localhost:${config.get<string>('API_PORT') ?? 3000}`).replace(/\/$/, '');
}

/**
 * Deezer preview MP3 URLs are signed and expire after ~15 minutes, so clients get a
 * stable URL on this API that redirects to a fresh preview (see PreviewController).
 */
export function deezerPreviewUrl(config: ConfigService, trackId: number): string {
  return `${publicUrl(config)}/api/preview/deezer/${trackId}`;
}
