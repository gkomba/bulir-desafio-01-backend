import { CreateService } from '../application/create-service.use-case.js';
import { DeleteService } from '../application/delete-service.use-case.js';
import { GetService } from '../application/get-service.use-case.js';
import { ListServices } from '../application/list-services.use-case.js';
import { UpdateService } from '../application/update-service.use-case.js';
import { InMemoryServiceRepository } from './in-memory-service.repository.js';

export function createServicesContext() {
  const services = new InMemoryServiceRepository();
  return {
    services,
    createService: new CreateService(services),
    listServices: new ListServices(services),
    getService: new GetService(services),
    updateService: new UpdateService(services),
    deleteService: new DeleteService(services),
  };
}

export type ServicesContext = ReturnType<typeof createServicesContext>;

export const validService = {
  name: 'Corte de cabelo',
  description: 'Corte masculino com acabamento',
  priceCents: 500_000,
} as const;
