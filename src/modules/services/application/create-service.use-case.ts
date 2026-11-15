import { Injectable } from '@nestjs/common';
import {
  DEFAULT_SERVICE_CATEGORY,
  type ServiceCategory,
} from '../domain/service-category.js';
import type { ServiceEntity } from '../domain/service.entity.js';
import { ServiceRepository } from '../domain/service.repository.js';

export interface CreateServiceInput {
  name: string;
  description: string;
  priceCents: number;
  /** Sem categoria, o serviço fica em "Outros". */
  category?: ServiceCategory;
}

@Injectable()
export class CreateService {
  constructor(private readonly services: ServiceRepository) {}

  execute(
    providerId: string,
    input: CreateServiceInput,
  ): Promise<ServiceEntity> {
    return this.services.create({
      providerId,
      ...input,
      category: input.category ?? DEFAULT_SERVICE_CATEGORY,
    });
  }
}
