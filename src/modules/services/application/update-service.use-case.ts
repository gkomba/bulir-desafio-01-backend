import { Injectable } from '@nestjs/common';
import type { ServiceEntity, ServicePatch } from '../domain/service.entity.js';
import { ImageStorage } from '../domain/image-storage.js';
import { ServiceRepository } from '../domain/service.repository.js';
import {
  InvalidServiceImageError,
  NotServiceOwnerError,
  ServiceNotFoundError,
} from '../domain/services.errors.js';

@Injectable()
export class UpdateService {
  constructor(
    private readonly services: ServiceRepository,
    private readonly images: ImageStorage,
  ) {}

  async execute(
    providerId: string,
    serviceId: string,
    patch: ServicePatch,
  ): Promise<ServiceEntity> {
    const service = await this.services.findById(serviceId);
    if (!service) throw new ServiceNotFoundError();
    if (service.providerId !== providerId) throw new NotServiceOwnerError();
    // `null` tira a imagem; um endereço tem de ser de uma imagem enviada para a plataforma.
    if (
      patch.imageUrl !== undefined &&
      patch.imageUrl !== null &&
      !this.images.isOwnImageUrl(patch.imageUrl)
    ) {
      throw new InvalidServiceImageError();
    }
    return this.services.update(serviceId, patch);
  }
}
