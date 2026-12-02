import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module';
import { HealthController } from '../health/health.controller';
import { MetadataModule } from '../metadata/metadata.module';
import { PlaylistModule } from '../playlist/playlist.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SearchModule } from '../search/search.module';
import { ShareController } from '../share/share.controller';
import { WrapsModule } from '../wraps/wraps.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '../../.env'], cache: true }),
    // Global default: 120 requests/min per IP; heavier routes set stricter limits with @Throttle.
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }] }),
    PrismaModule,
    AuthModule,
    MetadataModule,
    PlaylistModule,
    SearchModule,
    WrapsModule,
  ],
  controllers: [HealthController, ShareController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
