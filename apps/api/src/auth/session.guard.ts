import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { SessionService } from './session.service';

export type AuthedRequest = Request & { userId: string };

/** Requires a valid session cookie; sets `req.userId`. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const userId = this.sessions.userIdFrom(req);
    if (!userId) throw new UnauthorizedException({ error: 'not_logged_in' });
    req.userId = userId;
    return true;
  }
}
