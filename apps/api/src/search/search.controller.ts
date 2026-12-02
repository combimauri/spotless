import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { SearchResult, SearchService, SearchType } from './search.service';

const TYPES: SearchType[] = ['artist', 'track', 'album'];

@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async find(
    @Query('type') type: string | undefined,
    @Query('q') q: string | undefined,
    @Query('limit') limitParam: string | undefined,
  ): Promise<{ type: SearchType; q: string; results: SearchResult[] }> {
    const searchType = (type ?? 'track') as SearchType;
    if (!TYPES.includes(searchType)) throw new BadRequestException('type must be artist, track or album');
    const query = (q ?? '').replace(/\s+/g, ' ').trim();
    if (query.length < 1 || query.length > 120) throw new BadRequestException('q must be 1-120 characters');
    const limit = limitParam ? Number(limitParam) : 8;
    if (!Number.isInteger(limit) || limit < 1 || limit > 25) throw new BadRequestException('limit must be 1-25');
    return { type: searchType, q: query, results: await this.search.search(searchType, query, limit) };
  }
}
