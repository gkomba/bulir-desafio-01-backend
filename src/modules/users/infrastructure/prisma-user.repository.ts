import { Injectable } from '@nestjs/common';
import type { User as PrismaUser } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import type { NewUser, UserEntity } from '../domain/user.entity.js';
import { UserRepository } from '../domain/user.repository.js';

/** O saldo é BIGINT na base de dados (o teto não cabe em 32 bits) e number no domínio. */
function toEntity(row: PrismaUser): UserEntity {
  return { ...row, balanceCents: Number(row.balanceCents) };
}

@Injectable()
export class PrismaUserRepository extends UserRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(id: string): Promise<UserEntity | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row && toEntity(row);
  }

  async findByIds(ids: string[]): Promise<UserEntity[]> {
    const rows = await this.prisma.user.findMany({
      where: { id: { in: ids } },
    });
    return rows.map(toEntity);
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    const row = await this.prisma.user.findUnique({ where: { email } });
    return row && toEntity(row);
  }

  async findByNif(nif: string): Promise<UserEntity | null> {
    const row = await this.prisma.user.findUnique({ where: { nif } });
    return row && toEntity(row);
  }

  async existsByEmailOrNif(
    email: string,
    nif: string | null,
  ): Promise<boolean> {
    const found = await this.prisma.user.findFirst({
      where: { OR: [{ email }, ...(nif ? [{ nif }] : [])] },
      select: { id: true },
    });
    return found !== null;
  }

  async create(data: NewUser): Promise<UserEntity> {
    return toEntity(await this.prisma.user.create({ data }));
  }
}
