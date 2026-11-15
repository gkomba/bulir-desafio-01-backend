import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module.js';
import { ForgotPassword } from './application/forgot-password.use-case.js';
import { FRONTEND_URL } from './application/frontend-url.token.js';
import { GetProfile } from './application/get-profile.use-case.js';
import { LoginUser } from './application/login-user.use-case.js';
import { LogoutUser } from './application/logout-user.use-case.js';
import { RefreshSession } from './application/refresh-session.use-case.js';
import { RegisterUser } from './application/register-user.use-case.js';
import { ResetPassword } from './application/reset-password.use-case.js';
import { AccessTokenService } from './domain/access-token.service.js';
import { MailSender } from './domain/mail-sender.js';
import { OpaqueTokenService } from './domain/opaque-token.service.js';
import { PasswordHasher } from './domain/password-hasher.js';
import { PasswordResetRepository } from './domain/password-reset.repository.js';
import { RefreshTokenRepository } from './domain/refresh-token.repository.js';
import { BcryptPasswordHasher } from './infrastructure/bcrypt-password-hasher.js';
import { CryptoOpaqueTokenService } from './infrastructure/crypto-opaque-token.service.js';
import {
  accessTokenSignOptions,
  JwtAccessTokenService,
} from './infrastructure/jwt-access-token.service.js';
import { assertStrongJwtSecret } from './infrastructure/jwt-secret.js';
import { PrismaPasswordResetRepository } from './infrastructure/prisma-password-reset.repository.js';
import { PrismaRefreshTokenRepository } from './infrastructure/prisma-refresh-token.repository.js';
import { ResendMailSender } from './infrastructure/resend-mail-sender.js';
import { AuthController } from './presentation/auth.controller.js';
import { JwtAuthGuard } from './presentation/guards/jwt-auth.guard.js';
import { RolesGuard } from './presentation/guards/roles.guard.js';

@Module({
  imports: [
    UsersModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: assertStrongJwtSecret(
          config.getOrThrow<string>('JWT_SECRET'),
          config.get<string>('NODE_ENV'),
        ),
        signOptions: accessTokenSignOptions,
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    RegisterUser,
    LoginUser,
    RefreshSession,
    LogoutUser,
    ForgotPassword,
    ResetPassword,
    GetProfile,
    {
      provide: FRONTEND_URL,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.getOrThrow<string>('FRONTEND_URL'),
    },
    { provide: PasswordHasher, useFactory: () => new BcryptPasswordHasher() },
    { provide: AccessTokenService, useClass: JwtAccessTokenService },
    { provide: OpaqueTokenService, useClass: CryptoOpaqueTokenService },
    { provide: MailSender, useClass: ResendMailSender },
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
