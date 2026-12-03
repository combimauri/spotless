import { Module } from '@nestjs/common';
import { TwinModule } from '../twin/twin.module';
import { DeviceController } from '../device/device.controller';
import { DeviceService } from '../device/device.service';
import { StatsController, WrapsController } from './wraps.controller';
import { WrapsService } from './wraps.service';

@Module({
  imports: [TwinModule],
  controllers: [WrapsController, StatsController, DeviceController],
  providers: [WrapsService, DeviceService],
  exports: [WrapsService],
})
export class WrapsModule {}
