import { Controller, Get, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { DeviceWrapSummary, WrapsService } from '../wraps/wraps.service';
import { DeviceService } from './device.service';

@Controller('device')
export class DeviceController {
  constructor(
    private readonly device: DeviceService,
    private readonly wraps: WrapsService,
  ) {}

  /** The Wrapped created from this device (newest first). Also issues/renews the device cookie. */
  @Get('wraps')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async mine(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<DeviceWrapSummary[]> {
    res.setHeader('Cache-Control', 'no-store');
    return this.wraps.listForDevice(this.device.ensure(req, res));
  }
}
