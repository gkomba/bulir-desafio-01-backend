import {
  type NewRefreshToken,
  RefreshTokenRepository,
  type RotationResult,
} from '../domain/refresh-token.repository.js';

interface StoredToken extends NewRefreshToken {
  revokedAt: Date | null;
}

export class InMemoryRefreshTokenRepository extends RefreshTokenRepository {
  readonly tokens: StoredToken[] = [];

  async create(data: NewRefreshToken): Promise<void> {
    this.tokens.push({ ...data, revokedAt: null });
  }

  async rotate(
    currentHash: string,
    next: Omit<NewRefreshToken, 'userId'>,
    now: Date,
  ): Promise<RotationResult> {
    const current = this.tokens.find((t) => t.tokenHash === currentHash);
    if (!current || current.expiresAt <= now) return { status: 'invalid' };
    if (current.revokedAt) {
      await this.revokeAllForUser(current.userId, now);
      return { status: 'reused' };
    }
    current.revokedAt = now;
    this.tokens.push({ userId: current.userId, ...next, revokedAt: null });
    return { status: 'rotated', userId: current.userId };
  }

  async revoke(tokenHash: string, now: Date): Promise<void> {
    const token = this.tokens.find((t) => t.tokenHash === tokenHash);
    if (token && !token.revokedAt) token.revokedAt = now;
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    for (const token of this.tokens) {
      if (token.userId === userId && !token.revokedAt) token.revokedAt = now;
    }
  }
}
