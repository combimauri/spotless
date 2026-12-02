import { Module } from '@nestjs/common';
import { DeviceController } from '../device/device.controller';
import { DeviceService } from '../device/device.service';
import { StatsController, WrapsController } from './wraps.controller';
import { WrapsService } from './wraps.service';

@Module({
  controllers: [WrapsController, StatsController, DeviceController],
  providers: [WrapsService, DeviceService],
  exports: [WrapsService],
})
export class WrapsModule {}
