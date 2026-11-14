import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import type { NewUser, UserEntity } from '../domain/user.entity.js';
import { UserRepository } from '../domain/user.repository.js';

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

  create(data: NewUser): Promise<UserEntity> {
    return this.prisma.user.create({ data });
  }
}
