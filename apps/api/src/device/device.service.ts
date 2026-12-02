import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { publicUrl } from '../common/public-url';

/**
 * Anonymous device identity, no login: a random 256-bit id in an httpOnly cookie.
 * The database only ever stores its SHA-256, so a leaked DB can't be used to
 * impersonate a device. The cookie is renewed on every visit that touches it.
 */
export const DEVICE_COOKIE = 'spotless_device';
/** Browsers cap cookie lifetime at ~400 days; renewing keeps active devices alive. */
const MAX_AGE_MS = 395 * 24 * 60 * 60 * 1000;
const ID_RE = /^[A-Za-z0-9_-]{43}$/;

export function hashDeviceId(id: string): string {
  return createHash('sha256').update(`spotless-device:${id}`).digest('hex');
}

export function isValidDeviceId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value);
}

@Injectable()
export class DeviceService {
  constructor(private readonly config: ConfigService) {}

  /** Hash of the caller's device id, or null when the request has no (valid) device cookie. */
  peek(req: Request): string | null {
    const raw = (req.cookies as Record<string, unknown> | undefined)?.[DEVICE_COOKIE];
    return isValidDeviceId(raw) ? hashDeviceId(raw) : null;
  }

  /** Hash of the caller's device id, creating the cookie if needed and refreshing its expiry. */
  ensure(req: Request, res: Response): string {
    const raw = (req.cookies as Record<string, unknown> | undefined)?.[DEVICE_COOKIE];
    const id = isValidDeviceId(raw) ? raw : randomBytes(32).toString('base64url');
    res.cookie(DEVICE_COOKIE, id, {
      httpOnly: true,
      sameSite: 'lax',
      secure: publicUrl(this.config).startsWith('https://'),
      path: '/',
      maxAge: MAX_AGE_MS,
    });
    return hashDeviceId(id);
  }
}
