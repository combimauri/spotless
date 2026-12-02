import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { WrappedData } from '@spotless/wrapped-core';
import type { Request, Response } from 'express';
import { DeviceService } from '../device/device.service';
import { validateWrappedData } from './wrap-validation';
import { CreateWrapDto } from './wraps.dto';
import { CreatedWrap, WrapsService } from './wraps.service';

@Controller('wraps')
export class WrapsController {
  constructor(
    private readonly wraps: WrapsService,
    private readonly device: DeviceService,
  ) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(
    @Body() body: CreateWrapDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CreatedWrap> {
    const errors = validateWrappedData(body.data);
    if (errors.length) throw new BadRequestException({ error: 'invalid_wrapped_data', details: errors });
    return this.wraps.create(
      { data: body.data as unknown as WrappedData, twinOptIn: body.twinOptIn, country: body.country },
      this.device.ensure(req, res),
    );
  }

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.wraps.get(slug);
  }

  @Delete(':slug')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async remove(
    @Param('slug') slug: string,
    @Headers('x-delete-token') token: string | undefined,
    @Req() req: Request,
  ): Promise<{ deleted: true }> {
    await this.wraps.delete(slug, token, this.device.peek(req));
    return { deleted: true };
  }
}

@Controller('stats')
export class StatsController {
  constructor(private readonly wraps: WrapsService) {}

  @Get()
  async stats(@Query('year') yearParam: string | undefined): Promise<{ year: number; usersCount: number }> {
    const year = yearParam ? Number(yearParam) : new Date().getUTCFullYear();
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new BadRequestException('Invalid year');
    return { year, usersCount: await this.wraps.usersCount(year) };
  }
}
