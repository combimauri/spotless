import { Controller, Get, NotFoundException, Param, ParseIntPipe, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { TtlCache } from '../common/ttl-cache';
import { DeezerClient } from './deezer.client';

/** GET /api/preview/deezer/:trackId → 302 to a fresh (signed, short-lived) Deezer preview MP3. */
@Controller('preview')
export class PreviewController {
  private readonly cache = new TtlCache<string | null>(8 * 60_000, 5_000);

  constructor(private readonly deezer: DeezerClient) {}

  @Get('deezer/:trackId')
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  async deezerPreview(@Param('trackId', ParseIntPipe) trackId: number, @Res() res: Response): Promise<void> {
    let url = this.cache.get(String(trackId));
    if (url === undefined) {
      const track = await this.deezer.get<{ preview?: string }>(`/track/${trackId}`).catch(() => null);
      url = track?.preview || null;
      this.cache.set(String(trackId), url);
    }
    if (!url) throw new NotFoundException({ error: 'preview_not_found' });
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.redirect(302, url);
  }
}
