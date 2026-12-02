import { Module } from '@nestjs/common';
import { MetadataModule } from '../metadata/metadata.module';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

@Module({
  imports: [MetadataModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
