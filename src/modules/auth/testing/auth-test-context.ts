import { JwtService } from '@nestjs/jwt';
import { InMemoryUserRepository } from '../../users/testing/in-memory-user.repository.js';
import { ForgotPassword } from '../application/forgot-password.use-case.js';
import { GetProfile } from '../application/get-profile.use-case.js';
import { LoginUser } from '../application/login-user.use-case.js';
import { LogoutUser } from '../application/logout-user.use-case.js';
import { RefreshSession } from '../application/refresh-session.use-case.js';
import { RegisterUser } from '../application/register-user.use-case.js';
import { ResetPassword } from '../application/reset-password.use-case.js';
import { BcryptPasswordHasher } from '../infrastructure/bcrypt-password-hasher.js';
import { CryptoOpaqueTokenService } from '../infrastructure/crypto-opaque-token.service.js';
import {
  accessTokenSignOptions,
  JwtAccessTokenService,
} from '../infrastructure/jwt-access-token.service.js';
import { FakeMailSender } from './fake-mail-sender.js';
import { InMemoryPasswordResetRepository } from './in-memory-password-reset.repository.js';
import { InMemoryRefreshTokenRepository } from './in-memory-refresh-token.repository.js';

export const FRONTEND = 'http://front.test';

/** Monta os casos de uso com implementações em memória, sem Nest nem base de dados. */
export function createAuthContext() {
  const users = new InMemoryUserRepository();
  const refreshTokens = new InMemoryRefreshTokenRepository();
  const passwordResets = new InMemoryPasswordResetRepository(users);
  const mail = new FakeMailSender();
  const hasher = new BcryptPasswordHasher(4);
  const opaqueTokens = new CryptoOpaqueTokenService();
  const jwt = new JwtService({
    secret: 'test-secret',
    signOptions: accessTokenSignOptions,
  });
  const accessTokens = new JwtAccessTokenService(jwt);

  return {
    users,
    refreshTokens,
    passwordResets,
    mail,
    hasher,
    opaqueTokens,
    jwt,
    accessTokens,
    registerUser: new RegisterUser(users, hasher),
    loginUser: new LoginUser(
      users,
      hasher,
      accessTokens,
      opaqueTokens,
      refreshTokens,
    ),
    refreshSession: new RefreshSession(
      users,
      accessTokens,
      opaqueTokens,
      refreshTokens,
    ),
    logoutUser: new LogoutUser(opaqueTokens, refreshTokens),
    forgotPassword: new ForgotPassword(
      users,
      opaqueTokens,
      passwordResets,
      mail,
      FRONTEND,
    ),
    resetPassword: new ResetPassword(
      hasher,
      opaqueTokens,
      passwordResets,
      refreshTokens,
    ),
    getProfile: new GetProfile(users),
  };
}

export type AuthContext = ReturnType<typeof createAuthContext>;

/** Cliente: nome, e-mail e senha, sem NIF. */
export const validRegistration = {
  fullName: 'Ana Silva',
  email: 'ana@exemplo.com',
  password: 'senha-forte-123',
  role: 'CLIENT',
} as const;

/** Prestador: o NIF é obrigatório. */
export const validProviderRegistration = {
  fullName: 'Paulo Barbeiro',
  nif: '123456789',
  email: 'paulo@exemplo.com',
  password: 'senha-forte-123',
  role: 'PROVIDER',
} as const;

export const tokenFromMail = (ctx: AuthContext): string =>
  new URL(ctx.mail.sent.at(-1)!.resetUrl).searchParams.get('token')!;
