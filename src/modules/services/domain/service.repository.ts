import type { ServiceCategory } from './service-category.js';
import type {
  NewService,
  ServiceEntity,
  ServicePatch,
} from './service.entity.js';

export interface ListServicesQuery {
  page: number;
  pageSize: number;
  providerId?: string;
  category?: ServiceCategory;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export abstract class ServiceRepository {
  abstract create(data: NewService): Promise<ServiceEntity>;

  /** Ignora serviços removidos. */
  abstract findById(id: string): Promise<ServiceEntity | null>;
  abstract list(query: ListServicesQuery): Promise<Page<ServiceEntity>>;
  abstract update(id: string, patch: ServicePatch): Promise<ServiceEntity>;

  /** Remoção lógica: preserva o histórico de reservas que referenciam o serviço. */
  abstract softDelete(id: string): Promise<void>;
}
