import { Controller, Get, HttpCode, NotFoundException, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleAuthGuard, GoogleConfiguredGuard, SessionUser } from './google';
import { AuthedRequest, SessionGuard } from './session.guard';
import { SESSION_COOKIE, SessionService } from './session.service';

export interface MeResponse {
  id: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  createdAt: Date;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly config: ConfigService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {}

  private get webOrigin(): string {
    return this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:4200';
  }

  /** Redirects to Google's consent screen. */
  @Get('google')
  @UseGuards(GoogleConfiguredGuard, GoogleAuthGuard)
  google(): void {
    // Passport redirects before reaching here.
  }

  @Get('google/callback')
  @UseGuards(GoogleConfiguredGuard, GoogleAuthGuard)
  callback(@Req() req: Request & { user?: SessionUser | null }, @Res() res: Response): void {
    if (!req.user?.id) {
      res.redirect(`${this.webOrigin}/?login=failed`);
      return;
    }
    res.cookie(SESSION_COOKIE, this.sessions.sign(req.user.id), this.sessions.cookieOptions());
    res.redirect(`${this.webOrigin}/me`);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  async me(@Req() req: AuthedRequest): Promise<MeResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, name: true, email: true, avatarUrl: true, createdAt: true },
    });
    if (!user) throw new NotFoundException({ error: 'user_not_found' });
    return user;
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response): { ok: true } {
    const options = this.sessions.cookieOptions();
    delete options.maxAge;
    res.clearCookie(SESSION_COOKIE, options);
    return { ok: true };
  }
}
