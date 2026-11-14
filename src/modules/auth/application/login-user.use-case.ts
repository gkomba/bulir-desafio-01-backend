import { Injectable } from '@nestjs/common';
import type { UserEntity } from '../../users/domain/user.entity.js';
import { UserRepository } from '../../users/domain/user.repository.js';
import { AccessTokenService } from '../domain/access-token.service.js';
import type { SessionTokens } from '../domain/auth-user.js';
import { InvalidCredentialsError } from '../domain/auth.errors.js';
import { OpaqueTokenService } from '../domain/opaque-token.service.js';
import { PasswordHasher } from '../domain/password-hasher.js';
import { RefreshTokenRepository } from '../domain/refresh-token.repository.js';
import { REFRESH_TOKEN_TTL_MS } from '../domain/session.policy.js';
import { type PublicUser, toPublicUser } from './public-user.js';

/** Entra-se com o e-mail ou com o NIF (só os prestadores têm NIF), e a senha. */
export interface LoginUserInput {
  email?: string;
  nif?: string;
  password: string;
}

@Injectable()
export class LoginUser {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly accessTokens: AccessTokenService,
    private readonly opaqueTokens: OpaqueTokenService,
    private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  async execute(
    input: LoginUserInput,
  ): Promise<{ tokens: SessionTokens; user: PublicUser }> {
    const user = await this.findUser(input);
    const valid = await this.hasher.compare(
      input.password,
      user?.passwordHash ?? null,
    );
    if (!user || !valid) throw new InvalidCredentialsError();

    const refreshToken = this.opaqueTokens.generate();
    await this.refreshTokens.create({
      userId: user.id,
      tokenHash: this.opaqueTokens.hash(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    const accessToken = await this.accessTokens.sign({
      id: user.id,
      role: user.role,
    });
    return {
      tokens: { accessToken, refreshToken },
      user: toPublicUser(user),
    };
  }

  private async findUser({
    email,
    nif,
  }: LoginUserInput): Promise<UserEntity | null> {
    if (email !== undefined) return this.users.findByEmail(email);
    if (nif !== undefined) return this.users.findByNif(nif);
    return null;
  }
}
