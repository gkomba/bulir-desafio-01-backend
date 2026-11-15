import { Module } from '@nestjs/common';
import { AuthorizeImageUpload } from './application/authorize-image-upload.use-case.js';
import { CreateService } from './application/create-service.use-case.js';
import { DeleteService } from './application/delete-service.use-case.js';
import { GetService } from './application/get-service.use-case.js';
import { ListServices } from './application/list-services.use-case.js';
import { UpdateService } from './application/update-service.use-case.js';
import { ImageStorage } from './domain/image-storage.js';
import { ServiceRepository } from './domain/service.repository.js';
import { CloudinaryImageStorage } from './infrastructure/cloudinary-image-storage.js';
import { PrismaServiceRepository } from './infrastructure/prisma-service.repository.js';
import { ServicesController } from './presentation/services.controller.js';

@Module({
  controllers: [ServicesController],
  providers: [
    CreateService,
    ListServices,
    GetService,
    UpdateService,
    DeleteService,
    AuthorizeImageUpload,
    { provide: ImageStorage, useClass: CloudinaryImageStorage },
    { provide: ServiceRepository, useClass: PrismaServiceRepository },
  ],
  exports: [ServiceRepository],
})
export class ServicesModule {}
