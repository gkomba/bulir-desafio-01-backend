import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import type { NewUser, UserEntity } from '../domain/user.entity.js';
import {
  MAX_BALANCE_CENTS,
  UserRepository,
} from '../domain/user.repository.js';

@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  findById(id: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByEmail(email: string): Promise<UserEntity | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async existsByEmailOrNif(email: string, nif: string): Promise<boolean> {
    const found = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { nif }] },
      select: { id: true },
    });
    return found !== null;
  }

  create(data: NewUser): Promise<UserEntity> {
    return this.prisma.user.create({ data });
  }

  async deposit(userId: string, amountCents: number): Promise<number | null> {
    // Condicional e atómico: dois depósitos simultâneos nunca passam do limite.
    const updated = await this.prisma.user.updateMany({
      where: {
        id: userId,
        balanceCents: { lte: MAX_BALANCE_CENTS - amountCents },
      },
      data: { balanceCents: { increment: amountCents } },
    });
    if (updated.count === 0) return null;
    const { balanceCents } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { balanceCents: true },
    });
    return balanceCents;
  }
}
