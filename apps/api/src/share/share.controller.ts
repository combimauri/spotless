import { Controller, Get, Header, Param, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { WrappedData } from '@spotless/wrapped-core';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { SLUG_RE } from '../wraps/wraps.service';
import { renderSharePage } from './share-page';

/** GET /s/:slug (outside the /api prefix): link-preview page that redirects to the web app. */
@Controller('s')
export class ShareController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get(':slug')
  @Header('Cache-Control', 'public, max-age=300')
  async share(@Param('slug') slug: string, @Res() res: Response): Promise<void> {
    // The share link lives on the web origin (the web server routes /s/* to this API),
    // so og:url / canonical must point there too.
    const web = (this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:4200').replace(/\/$/, '');
    const valid = SLUG_RE.test(slug);
    const wrap = valid
      ? await this.prisma.wrap.findUnique({ where: { slug }, select: { data: true } }).catch(() => null)
      : null;
    const html = renderSharePage({
      data: wrap ? (wrap.data as unknown as WrappedData) : undefined,
      targetUrl: wrap ? `${web}/w/${encodeURIComponent(slug)}` : web,
      canonicalUrl: `${web}/s/${encodeURIComponent(valid ? slug : '')}`,
    });
    res.status(wrap ? 200 : 404).type('html').send(html);
  }
}
