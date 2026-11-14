import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import {
  type NewRefreshToken,
  RefreshTokenRepository,
  type RotationResult,
} from '../domain/refresh-token.repository.js';

@Injectable()
export class PrismaRefreshTokenRepository extends RefreshTokenRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(data: NewRefreshToken): Promise<void> {
    await this.prisma.refreshToken.create({ data });
  }

  rotate(
    currentHash: string,
    next: Omit<NewRefreshToken, 'userId'>,
    now: Date,
  ): Promise<RotationResult> {
    return this.prisma.$transaction(async (tx) => {
      // updateMany condicional: só um pedido consegue revogar o token.
      const claimed = await tx.refreshToken.updateMany({
        where: {
          tokenHash: currentHash,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now },
      });

      const current = await tx.refreshToken.findUnique({
        where: { tokenHash: currentHash },
        select: { userId: true, revokedAt: true, expiresAt: true },
      });
      if (!current) return { status: 'invalid' };

      if (claimed.count === 0) {
        if (current.expiresAt <= now) return { status: 'invalid' };
        await tx.refreshToken.updateMany({
          where: { userId: current.userId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { status: 'reused' };
      }

      await tx.refreshToken.create({
        data: { userId: current.userId, ...next },
      });
      return { status: 'rotated', userId: current.userId };
    });
  }

  async revoke(tokenHash: string, now: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  async revokeAllForUser(userId: string, now: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });
  }
}
