import { randomUUID } from 'node:crypto';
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

export class InMemoryServiceRepository extends ServiceRepository {
  private readonly items: (ServiceEntity & { deletedAt: Date | null })[] = [];

  async create(data: NewService): Promise<ServiceEntity> {
    const now = new Date();
    const service = {
      id: randomUUID(),
      ...data,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    this.items.push(service);
    return service;
  }

  async findById(id: string): Promise<ServiceEntity | null> {
    return this.items.find((s) => s.id === id && !s.deletedAt) ?? null;
  }

  async list({
    page,
    pageSize,
    providerId,
    category,
  }: ListServicesQuery): Promise<Page<ServiceEntity>> {
    // Mais recentes primeiro: ordem de inserção invertida.
    const all = [...this.items]
      .reverse()
      .filter(
        (s) =>
          !s.deletedAt &&
          (!providerId || s.providerId === providerId) &&
          (!category || s.category === category),
      );
    const start = (page - 1) * pageSize;
    return {
      items: all.slice(start, start + pageSize),
      total: all.length,
      page,
      pageSize,
    };
  }

  async update(id: string, patch: ServicePatch): Promise<ServiceEntity> {
    const service = this.items.find((s) => s.id === id)!;
    // Como o Prisma, ignora campos `undefined`.
    const defined = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    );
    Object.assign(service, defined, { updatedAt: new Date() });
    return service;
  }

  async softDelete(id: string): Promise<void> {
    const service = this.items.find((s) => s.id === id);
    if (service) service.deletedAt = new Date();
  }
}
