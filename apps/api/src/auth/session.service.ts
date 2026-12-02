import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Request } from 'express';

export const SESSION_COOKIE = 'spotless_session';
const SESSION_TTL_S = 7 * 24 * 60 * 60;

/** Signs and reads the JWT session cookie (httpOnly, sameSite=lax, 7 days). */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  sign(userId: string): string {
    return this.jwt.sign({ sub: userId }, { expiresIn: SESSION_TTL_S });
  }

  cookieOptions(): CookieOptions {
    const publicUrl = this.config.get<string>('PUBLIC_URL') ?? '';
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: publicUrl.startsWith('https://'),
      path: '/',
      maxAge: SESSION_TTL_S * 1000,
    };
  }

  /** User id from a valid session cookie, or null. Never throws. */
  userIdFrom(req: Request): string | null {
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    if (!token) return null;
    try {
      const payload = this.jwt.verify<{ sub?: string }>(token);
      return typeof payload.sub === 'string' ? payload.sub : null;
    } catch {
      return null;
    }
  }
}
