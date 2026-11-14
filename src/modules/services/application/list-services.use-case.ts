import { Injectable } from '@nestjs/common';
import type { ServiceEntity } from '../domain/service.entity.js';
import {
  type ListServicesQuery,
  type Page,
  ServiceRepository,
} from '../domain/service.repository.js';

@Injectable()
export class ListServices {
  constructor(private readonly services: ServiceRepository) {}

  execute(query: ListServicesQuery): Promise<Page<ServiceEntity>> {
    return this.services.list(query);
  }
}
