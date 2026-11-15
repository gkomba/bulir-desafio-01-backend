import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import type {
  NewService,
  ServiceEntity,
  ServicePatch,
} from '../domain/service.entity.js';
import {
  type ListServicesQuery,
  type Page,
  ServiceRepository,
} from '../domain/service.repository.js';

@Injectable()
export class PrismaServiceRepository extends ServiceRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  create(data: NewService): Promise<ServiceEntity> {
    return this.prisma.service.create({ data });
  }

  findById(id: string): Promise<ServiceEntity | null> {
    return this.prisma.service.findFirst({ where: { id, deletedAt: null } });
  }

  async list({
    page,
    pageSize,
    providerId,
    category,
  }: ListServicesQuery): Promise<Page<ServiceEntity>> {
    const where = {
      deletedAt: null,
      ...(providerId && { providerId }),
      ...(category && { category }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.service.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.service.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  update(id: string, patch: ServicePatch): Promise<ServiceEntity> {
    return this.prisma.service.update({ where: { id }, data: patch });
  }

  async softDelete(id: string): Promise<void> {
    await this.prisma.service.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
