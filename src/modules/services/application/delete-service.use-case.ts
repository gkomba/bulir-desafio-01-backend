import { Injectable } from '@nestjs/common';
import { ServiceRepository } from '../domain/service.repository.js';
import {
  NotServiceOwnerError,
  ServiceNotFoundError,
} from '../domain/services.errors.js';

@Injectable()
export class DeleteService {
  constructor(private readonly services: ServiceRepository) {}

  async execute(providerId: string, serviceId: string): Promise<void> {
    const service = await this.services.findById(serviceId);
    if (!service) throw new ServiceNotFoundError();
    if (service.providerId !== providerId) throw new NotServiceOwnerError();
    await this.services.softDelete(serviceId);
  }
}
