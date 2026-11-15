import { AuthorizeImageUpload } from '../application/authorize-image-upload.use-case.js';
import { CreateService } from '../application/create-service.use-case.js';
import { DeleteService } from '../application/delete-service.use-case.js';
import { GetService } from '../application/get-service.use-case.js';
import { ListServices } from '../application/list-services.use-case.js';
import { UpdateService } from '../application/update-service.use-case.js';
import { FakeImageStorage } from './fake-image-storage.js';
import { InMemoryServiceRepository } from './in-memory-service.repository.js';

export function createServicesContext() {
  const services = new InMemoryServiceRepository();
  const images = new FakeImageStorage();
  return {
    services,
    images,
    createService: new CreateService(services, images),
    listServices: new ListServices(services),
    getService: new GetService(services),
    updateService: new UpdateService(services, images),
    deleteService: new DeleteService(services),
    authorizeImageUpload: new AuthorizeImageUpload(images),
  };
}

export type ServicesContext = ReturnType<typeof createServicesContext>;

export const validService = {
  name: 'Corte de cabelo',
  description: 'Corte masculino com acabamento',
  priceCents: 500_000,
} as const;
