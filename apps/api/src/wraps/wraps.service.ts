import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { WrappedData } from '@spotless/wrapped-core';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ArtistVector, artistVectorFrom, buildAudioTwin, pickTwin, topPercentFrom } from './twin';
import { stripServerFields } from './wrap-validation';

const SLUG_ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SLUG_RE = /^[A-Za-z0-9]{6,16}$/;
const MAX_TWIN_CANDIDATES = 5_000;

export function newSlug(length = 10): string {
  let slug = '';
  for (let i = 0; i < length; i++) slug += SLUG_ALPHABET[randomInt(SLUG_ALPHABET.length)];
  return slug;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export interface CreatedWrap {
  slug: string;
  deleteToken: string;
  data: WrappedData;
}

@Injectable()
export class WrapsService {
  private readonly logger = new Logger(WrapsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(
    input: { data: WrappedData; twinOptIn?: boolean; country?: string },
    userId: string | null,
  ): Promise<CreatedWrap> {
    const data = stripServerFields(input.data);
    const minutes = Math.round(data.minutesListened);
    const artistVector = artistVectorFrom(data);
    const deleteToken = randomBytes(24).toString('base64url');

    // If the session points to a deleted user, store the wrap anonymously.
    const ownerId = userId ? ((await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))?.id ?? null) : null;

    let wrap: { id: string; slug: string } | null = null;
    for (let attempt = 0; attempt < 5 && !wrap; attempt++) {
      try {
        wrap = await this.prisma.wrap.create({
          data: {
            slug: newSlug(),
            year: data.year,
            data: toJson(data),
            minutes,
            dataKind: data.dataKind,
            artistVector: toJson(artistVector),
            country: input.country ?? null,
            twinOptIn: input.twinOptIn ?? false,
            userId: ownerId,
            deleteTokenHash: sha256(deleteToken),
          },
          select: { id: true, slug: true },
        });
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
      }
    }
    if (!wrap) throw new Error('Could not allocate a unique slug');

    const measured = data.dataKind === 'measured';
    const [usersCount, measuredTotal, fewer] = await Promise.all([
      this.prisma.wrap.count({ where: { year: data.year } }),
      measured ? this.prisma.wrap.count({ where: { year: data.year, dataKind: 'measured' } }) : Promise.resolve(0),
      measured
        ? this.prisma.wrap.count({ where: { year: data.year, dataKind: 'measured', minutes: { lt: minutes } } })
        : Promise.resolve(0),
    ]);

    const final: WrappedData = { ...data, usersCount };
    const topPercent = measured ? topPercentFrom(fewer, measuredTotal) : undefined;
    if (topPercent !== undefined) final.topPercent = topPercent;

    try {
      const audioTwin = await this.findTwin(wrap.id, data, artistVector, ownerId);
      if (audioTwin) final.audioTwin = audioTwin;
    } catch (err) {
      this.logger.warn(`Audio twin lookup failed: ${(err as Error).message}`);
    }

    await this.prisma.wrap.update({ where: { id: wrap.id }, data: { data: toJson(final) } });
    return { slug: wrap.slug, deleteToken, data: final };
  }

  private async findTwin(wrapId: string, data: WrappedData, vector: ArtistVector, userId: string | null) {
    if (!Object.keys(vector).length) return undefined;
    const rows = await this.prisma.wrap.findMany({
      where: {
        year: data.year,
        dataKind: { in: ['measured', 'ranked'] },
        twinOptIn: true,
        id: { not: wrapId },
        ...(userId ? { OR: [{ userId: null }, { userId: { not: userId } }] } : {}),
      },
      select: { id: true, artistVector: true, country: true },
      orderBy: { createdAt: 'desc' },
      take: MAX_TWIN_CANDIDATES,
    });
    const best = pickTwin(
      vector,
      rows.map((r) => ({ id: r.id, country: r.country, artistVector: (r.artistVector ?? {}) as ArtistVector })),
    );
    if (!best) return undefined;
    const twin = await this.prisma.wrap.findUnique({ where: { id: best.candidate.id }, select: { data: true } });
    if (!twin) return undefined;
    return buildAudioTwin(data, twin.data as unknown as WrappedData, best.similarity, best.candidate.country);
  }

  async get(slug: string): Promise<{ slug: string; data: WrappedData; createdAt: Date }> {
    if (!SLUG_RE.test(slug)) throw new NotFoundException({ error: 'wrap_not_found' });
    const wrap = await this.prisma.wrap.findUnique({ where: { slug }, select: { slug: true, data: true, createdAt: true } });
    if (!wrap) throw new NotFoundException({ error: 'wrap_not_found' });
    return { slug: wrap.slug, data: wrap.data as unknown as WrappedData, createdAt: wrap.createdAt };
  }

  async delete(slug: string, token: string | undefined, userId: string | null): Promise<void> {
    if (!SLUG_RE.test(slug)) throw new NotFoundException({ error: 'wrap_not_found' });
    const wrap = await this.prisma.wrap.findUnique({ where: { slug }, select: { id: true, deleteTokenHash: true, userId: true } });
    if (!wrap) throw new NotFoundException({ error: 'wrap_not_found' });
    const tokenOk =
      !!token &&
      timingSafeEqual(Buffer.from(sha256(token), 'hex'), Buffer.from(wrap.deleteTokenHash, 'hex'));
    const ownerOk = !!userId && wrap.userId === userId;
    if (!tokenOk && !ownerOk) throw new ForbiddenException({ error: 'not_allowed' });
    await this.prisma.wrap.delete({ where: { id: wrap.id } });
  }

  usersCount(year: number): Promise<number> {
    return this.prisma.wrap.count({ where: { year } });
  }
}
