import { Injectable } from '@nestjs/common';
import type { ServiceEntity } from '../domain/service.entity.js';
import { ServiceRepository } from '../domain/service.repository.js';
import { ServiceNotFoundError } from '../domain/services.errors.js';

@Injectable()
export class GetService {
  constructor(private readonly services: ServiceRepository) {}

  async execute(id: string): Promise<ServiceEntity> {
    const service = await this.services.findById(id);
    if (!service) throw new ServiceNotFoundError();
    return service;
  }
}
