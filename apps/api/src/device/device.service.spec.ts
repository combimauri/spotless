import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { DEVICE_COOKIE, DeviceService, hashDeviceId, isValidDeviceId } from './device.service';

const config = (publicUrl: string) => ({ get: (k: string) => (k === 'PUBLIC_URL' ? publicUrl : undefined) }) as unknown as ConfigService;
const req = (cookie?: string) => ({ cookies: cookie === undefined ? {} : { [DEVICE_COOKIE]: cookie } }) as unknown as Request;
const res = () => {
  const calls: { name: string; value: string; opts: Record<string, unknown> }[] = [];
  return { calls, cookie: (name: string, value: string, opts: Record<string, unknown>) => calls.push({ name, value, opts }) } as unknown as Response & {
    calls: typeof calls;
  };
};

describe('DeviceService', () => {
  const valid = 'a'.repeat(43);

  it('validates ids strictly', () => {
    expect(isValidDeviceId(valid)).toBe(true);
    expect(isValidDeviceId('short')).toBe(false);
    expect(isValidDeviceId(`${'a'.repeat(42)}!`)).toBe(false);
    expect(isValidDeviceId(undefined)).toBe(false);
  });

  it('peek returns the hash only for a valid cookie', () => {
    const svc = new DeviceService(config('https://x.app'));
    expect(svc.peek(req(valid))).toBe(hashDeviceId(valid));
    expect(svc.peek(req('nope'))).toBeNull();
    expect(svc.peek(req())).toBeNull();
  });

  it('ensure creates a new random id when missing, as a secure httpOnly cookie over https', () => {
    const svc = new DeviceService(config('https://x.app'));
    const r = res();
    const hash = svc.ensure(req(), r);
    expect(r.calls).toHaveLength(1);
    const { name, value, opts } = r.calls[0];
    expect(name).toBe(DEVICE_COOKIE);
    expect(isValidDeviceId(value)).toBe(true);
    expect(hash).toBe(hashDeviceId(value));
    expect(opts).toMatchObject({ httpOnly: true, sameSite: 'lax', secure: true, path: '/' });
  });

  it('ensure keeps (and renews) an existing id; not secure on plain http', () => {
    const svc = new DeviceService(config('http://localhost:3000'));
    const r = res();
    expect(svc.ensure(req(valid), r)).toBe(hashDeviceId(valid));
    expect(r.calls[0].value).toBe(valid);
    expect(r.calls[0].opts['secure']).toBe(false);
  });

  it('never stores the raw id: the hash differs from the id', () => {
    expect(hashDeviceId(valid)).not.toContain(valid);
    expect(hashDeviceId(valid)).toMatch(/^[0-9a-f]{64}$/);
  });
});
