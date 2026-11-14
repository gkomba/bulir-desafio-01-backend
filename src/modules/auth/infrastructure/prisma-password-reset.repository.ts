import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import {
  type NewPasswordResetToken,
  PasswordResetRepository,
} from '../domain/password-reset.repository.js';

@Injectable()
export class PrismaPasswordResetRepository extends PasswordResetRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(data: NewPasswordResetToken): Promise<void> {
    await this.prisma.passwordResetToken.create({ data });
  }

  consume(
    tokenHash: string,
    newPasswordHash: string,
    now: Date,
  ): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      // updateMany condicional garante que só uma chamada consome o token.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count === 0) return null;

      const token = await tx.passwordResetToken.findUniqueOrThrow({
        where: { tokenHash },
        select: { userId: true },
      });
      await tx.user.update({
        where: { id: token.userId },
        data: { passwordHash: newPasswordHash },
      });
      return token.userId;
    });
  }
}
