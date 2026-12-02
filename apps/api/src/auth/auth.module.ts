import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthController } from './auth.controller';
import { GoogleStrategy, readGoogleConfig } from './google';
import { MeController } from './me.controller';
import { SessionGuard } from './session.guard';
import { SessionService } from './session.service';

@Module({
  imports: [
    PassportModule.register({ session: false }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        let secret = config.get<string>('JWT_SECRET')?.trim();
        if (!secret) {
          secret = randomBytes(32).toString('hex');
          new Logger('AuthModule').warn('JWT_SECRET is not set: using a random secret (sessions reset on restart).');
        }
        return { secret };
      },
    }),
  ],
  controllers: [AuthController, MeController],
  providers: [
    SessionService,
    SessionGuard,
    {
      provide: 'GOOGLE_STRATEGY',
      inject: [ConfigService, PrismaService],
      useFactory: (config: ConfigService, prisma: PrismaService) => {
        const google = readGoogleConfig(config);
        if (!google) {
          new Logger('AuthModule').log('Google login disabled (GOOGLE_* env vars not set).');
          return null;
        }
        return new GoogleStrategy(google, prisma);
      },
    },
  ],
  exports: [SessionService, SessionGuard],
})
export class AuthModule {}
