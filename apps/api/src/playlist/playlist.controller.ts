import { BadRequestException, Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { PlaylistResult, PlaylistService } from './playlist.service';

@Controller('playlist')
export class PlaylistController {
  constructor(private readonly playlists: PlaylistService) {}

  /** Read a public playlist link (YouTube Music Recap, Apple Music Replay, Deezer…) and match its songs. */
  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  import(@Body() body: { url?: unknown }): Promise<PlaylistResult> {
    const url = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!url || url.length > 500) throw new BadRequestException({ error: 'unsupported_url' });
    return this.playlists.import(url);
  }
}
