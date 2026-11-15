import { Injectable } from '@nestjs/common';
import {
  DEFAULT_SERVICE_CATEGORY,
  type ServiceCategory,
} from '../domain/service-category.js';
import type { ServiceEntity } from '../domain/service.entity.js';
import { ImageStorage } from '../domain/image-storage.js';
import { ServiceRepository } from '../domain/service.repository.js';
import { InvalidServiceImageError } from '../domain/services.errors.js';

export interface CreateServiceInput {
  name: string;
  description: string;
  priceCents: number;
  /** Sem categoria, o serviço fica em "Outros". */
  category?: ServiceCategory;
  /** Endereço de uma imagem já enviada, ou nada. */
  imageUrl?: string | null;
}

@Injectable()
export class CreateService {
  constructor(
    private readonly services: ServiceRepository,
    private readonly images: ImageStorage,
  ) {}

  async execute(
    providerId: string,
    input: CreateServiceInput,
  ): Promise<ServiceEntity> {
    const imageUrl = input.imageUrl ?? null;
    if (imageUrl !== null && !this.images.isOwnImageUrl(imageUrl)) {
      throw new InvalidServiceImageError();
    }
    return this.services.create({
      providerId,
      ...input,
      category: input.category ?? DEFAULT_SERVICE_CATEGORY,
      imageUrl,
    });
  }
}
