import { Injectable } from '@nestjs/common';
import { OpaqueTokenService } from '../domain/opaque-token.service.js';
import { RefreshTokenRepository } from '../domain/refresh-token.repository.js';

@Injectable()
export class LogoutUser {
  constructor(
    private readonly opaqueTokens: OpaqueTokenService,
    private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  async execute(currentToken: string | undefined): Promise<void> {
    if (!currentToken) return;
    await this.refreshTokens.revoke(
      this.opaqueTokens.hash(currentToken),
      new Date(),
    );
  }
}
