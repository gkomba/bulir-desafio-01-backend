import { Injectable } from '@nestjs/common';
import { UserRepository } from '../../users/domain/user.repository.js';
import { AccessTokenService } from '../domain/access-token.service.js';
import type { SessionTokens } from '../domain/auth-user.js';
import { InvalidSessionError } from '../domain/auth.errors.js';
import { OpaqueTokenService } from '../domain/opaque-token.service.js';
import { RefreshTokenRepository } from '../domain/refresh-token.repository.js';
import { REFRESH_TOKEN_TTL_MS } from '../domain/session.policy.js';

@Injectable()
export class RefreshSession {
  constructor(
    private readonly users: UserRepository,
    private readonly accessTokens: AccessTokenService,
    private readonly opaqueTokens: OpaqueTokenService,
    private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  async execute(currentToken: string | undefined): Promise<SessionTokens> {
    if (!currentToken) throw new InvalidSessionError();

    const refreshToken = this.opaqueTokens.generate();
    const result = await this.refreshTokens.rotate(
      this.opaqueTokens.hash(currentToken),
      {
        tokenHash: this.opaqueTokens.hash(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
      new Date(),
    );
    if (result.status !== 'rotated') throw new InvalidSessionError();

    const user = await this.users.findById(result.userId);
    if (!user) throw new InvalidSessionError();

    const accessToken = await this.accessTokens.sign({
      id: user.id,
      role: user.role,
    });
    return { accessToken, refreshToken };
  }
}
