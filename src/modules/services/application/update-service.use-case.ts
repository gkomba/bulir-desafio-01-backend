import { Injectable } from '@nestjs/common';
import type { ServiceEntity, ServicePatch } from '../domain/service.entity.js';
import { ServiceRepository } from '../domain/service.repository.js';
import {
  NotServiceOwnerError,
  ServiceNotFoundError,
} from '../domain/services.errors.js';

@Injectable()
export class UpdateService {
  constructor(private readonly services: ServiceRepository) {}

  async execute(
    providerId: string,
    serviceId: string,
    patch: ServicePatch,
  ): Promise<ServiceEntity> {
    const service = await this.services.findById(serviceId);
    if (!service) throw new ServiceNotFoundError();
    if (service.providerId !== providerId) throw new NotServiceOwnerError();
    return this.services.update(serviceId, patch);
  }
}
