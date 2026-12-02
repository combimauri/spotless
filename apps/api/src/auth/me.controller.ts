import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import type { WrappedData } from '@spotless/wrapped-core';
import { PrismaService } from '../prisma/prisma.service';
import { AuthedRequest, SessionGuard } from './session.guard';

export interface MyWrapSummary {
  slug: string;
  year: number;
  createdAt: Date;
  minutes: number;
  dataKind: string;
  topArtist?: { name: string; imageUrl?: string };
}

@Controller('me')
@UseGuards(SessionGuard)
export class MeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('wraps')
  async wraps(@Req() req: AuthedRequest): Promise<MyWrapSummary[]> {
    const rows = await this.prisma.wrap.findMany({
      where: { userId: req.userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { slug: true, year: true, createdAt: true, minutes: true, dataKind: true, data: true },
    });
    return rows.map(({ data, ...row }) => {
      const top = (data as unknown as WrappedData)?.topArtists?.[0];
      return { ...row, ...(top ? { topArtist: { name: top.name, ...(top.imageUrl ? { imageUrl: top.imageUrl } : {}) } } : {}) };
    });
  }
}
