import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { MetadataRequestDto } from './metadata.dto';
import { MetadataResult, MetadataService } from './metadata.service';

@Controller('metadata')
export class MetadataController {
  constructor(private readonly metadata: MetadataService) {}

  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  resolve(@Body() body: MetadataRequestDto): Promise<MetadataResult> {
    return this.metadata.resolve(body);
  }
}
