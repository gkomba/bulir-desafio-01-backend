import { Injectable } from '@nestjs/common';
import type { ServiceEntity } from '../domain/service.entity.js';
import { ServiceRepository } from '../domain/service.repository.js';

export interface CreateServiceInput {
  name: string;
  description: string;
  priceCents: number;
}

@Injectable()
export class CreateService {
  constructor(private readonly services: ServiceRepository) {}

  execute(
    providerId: string,
    input: CreateServiceInput,
  ): Promise<ServiceEntity> {
    return this.services.create({ providerId, ...input });
  }
}
