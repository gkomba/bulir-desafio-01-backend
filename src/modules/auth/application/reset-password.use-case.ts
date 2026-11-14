import { Injectable } from '@nestjs/common';
import { InvalidResetTokenError } from '../domain/auth.errors.js';
import { OpaqueTokenService } from '../domain/opaque-token.service.js';
import { PasswordHasher } from '../domain/password-hasher.js';
import { PasswordResetRepository } from '../domain/password-reset.repository.js';
import { RefreshTokenRepository } from '../domain/refresh-token.repository.js';

export interface ResetPasswordInput {
  token: string;
  password: string;
}

@Injectable()
export class ResetPassword {
  constructor(
    private readonly hasher: PasswordHasher,
    private readonly opaqueTokens: OpaqueTokenService,
    private readonly passwordResets: PasswordResetRepository,
    private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  async execute(input: ResetPasswordInput): Promise<void> {
    const userId = await this.passwordResets.consume(
      this.opaqueTokens.hash(input.token),
      await this.hasher.hash(input.password),
      new Date(),
    );
    if (!userId) throw new InvalidResetTokenError();
    // Termina todas as sessões abertas: o refresh deixa de funcionar.
    await this.refreshTokens.revokeAllForUser(userId, new Date());
  }
}
