import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module.js';
import { accessTokenSignOptions } from './auth.jwt.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { PasswordResetRepository } from './password-reset/password-reset.repository.js';
import { PrismaPasswordResetRepository } from './password-reset/prisma-password-reset.repository.js';
import { PrismaRefreshTokenRepository } from './refresh-token/prisma-refresh-token.repository.js';
import { RefreshTokenRepository } from './refresh-token/refresh-token.repository.js';
import { RolesGuard } from './guards/roles.guard.js';

@Module({
  imports: [
    UsersModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: accessTokenSignOptions,
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    { provide: RefreshTokenRepository, useClass: PrismaRefreshTokenRepository },
    {
      provide: PasswordResetRepository,
      useClass: PrismaPasswordResetRepository,
    },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
