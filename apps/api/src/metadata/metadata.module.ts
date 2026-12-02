import { Module } from '@nestjs/common';
import { DeezerClient } from './deezer.client';
import { ItunesClient } from './itunes.client';
import { MetadataController } from './metadata.controller';
import { MetadataService } from './metadata.service';
import { PreviewController } from './preview.controller';

@Module({
  controllers: [MetadataController, PreviewController],
  providers: [MetadataService, DeezerClient, ItunesClient],
  exports: [DeezerClient, MetadataService],
})
export class MetadataModule {}
