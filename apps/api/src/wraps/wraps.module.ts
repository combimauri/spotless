import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { StatsController, WrapsController } from './wraps.controller';
import { WrapsService } from './wraps.service';

@Module({
  imports: [AuthModule],
  controllers: [WrapsController, StatsController],
  providers: [WrapsService],
  exports: [WrapsService],
})
export class WrapsModule {}
