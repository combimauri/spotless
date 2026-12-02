import { CanActivate, ExecutionContext, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard, PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy } from 'passport-google-oauth20';
import { PrismaService } from '../prisma/prisma.service';

export interface GoogleConfig {
  clientID: string;
  clientSecret: string;
  callbackURL: string;
}

export function readGoogleConfig(config: ConfigService): GoogleConfig | null {
  const clientID = config.get<string>('GOOGLE_CLIENT_ID')?.trim();
  const clientSecret = config.get<string>('GOOGLE_CLIENT_SECRET')?.trim();
  const callbackURL = config.get<string>('GOOGLE_CALLBACK_URL')?.trim();
  return clientID && clientSecret && callbackURL ? { clientID, clientSecret, callbackURL } : null;
}

export interface SessionUser {
  id: string;
}

/** Registered only when GOOGLE_* env vars are present (see AuthModule). */
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    google: GoogleConfig,
    private readonly prisma: PrismaService,
  ) {
    super({ ...google, scope: ['profile', 'email'] });
  }

  async validate(_accessToken: string, _refreshToken: string, profile: Profile): Promise<SessionUser> {
    const data = {
      email: profile.emails?.[0]?.value ?? null,
      name: profile.displayName || null,
      avatarUrl: profile.photos?.[0]?.value ?? null,
    };
    const user = await this.prisma.user.upsert({
      where: { googleId: profile.id },
      create: { googleId: profile.id, ...data },
      update: data,
      select: { id: true },
    });
    return { id: user.id };
  }
}

/** 503 {"error":"google_login_not_configured"} when Google login is not set up. */
@Injectable()
export class GoogleConfiguredGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(): boolean {
    if (!readGoogleConfig(this.config)) throw new ServiceUnavailableException({ error: 'google_login_not_configured' });
    return true;
  }
}

/** Passport Google guard; failures (user cancelled…) yield `req.user = null` instead of a 401. */
@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  override getAuthenticateOptions() {
    return { session: false, scope: ['profile', 'email'], prompt: 'select_account' };
  }

  override handleRequest<TUser = SessionUser | null>(err: unknown, user: TUser | false): TUser {
    return (err || !user ? null : user) as TUser;
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      await super.canActivate(context);
    } catch {
      // handled in the controller (req.user stays empty)
    }
    return true;
  }
}
