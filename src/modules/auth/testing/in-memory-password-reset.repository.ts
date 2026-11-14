import { InMemoryUserRepository } from '../../users/testing/in-memory-user.repository.js';
import {
  type NewPasswordResetToken,
  PasswordResetRepository,
} from '../domain/password-reset.repository.js';

interface StoredToken extends NewPasswordResetToken {
  usedAt: Date | null;
}

export class InMemoryPasswordResetRepository extends PasswordResetRepository {
  readonly tokens: StoredToken[] = [];

  constructor(private readonly users: InMemoryUserRepository) {
    super();
  }

  async create(data: NewPasswordResetToken): Promise<void> {
    this.tokens.push({ ...data, usedAt: null });
  }

  async consume(
    tokenHash: string,
    newPasswordHash: string,
    now: Date,
  ): Promise<string | null> {
    const token = this.tokens.find((t) => t.tokenHash === tokenHash);
    if (!token || token.usedAt || token.expiresAt <= now) return null;
    token.usedAt = now;
    await this.users.updatePasswordHash(token.userId, newPasswordHash);
    return token.userId;
  }
}
