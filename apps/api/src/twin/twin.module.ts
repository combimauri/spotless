import { Module } from '@nestjs/common';
import { MetadataModule } from '../metadata/metadata.module';
import { CountryChartsService } from './country-charts.service';

@Module({
  imports: [MetadataModule],
  providers: [CountryChartsService],
  exports: [CountryChartsService],
})
export class TwinModule {}
