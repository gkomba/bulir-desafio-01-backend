import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../auth/presentation/decorators/roles.decorator.js';
import { User } from '../../auth/presentation/decorators/user.decorator.js';
import { ACCESS_COOKIE_NAME } from '../../auth/presentation/auth.constants.js';
import { Role } from '../../users/domain/role.enum.js';
import { AuthorizeImageUpload } from '../application/authorize-image-upload.use-case.js';
import { CreateService } from '../application/create-service.use-case.js';
import { DeleteService } from '../application/delete-service.use-case.js';
import { GetService } from '../application/get-service.use-case.js';
import { ListServices } from '../application/list-services.use-case.js';
import { UpdateService } from '../application/update-service.use-case.js';
import type { UploadAuthorization } from '../domain/image-storage.js';
import type { ServiceEntity } from '../domain/service.entity.js';
import type { Page } from '../domain/service.repository.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { ListServicesQueryDto } from './dto/list-services.query.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import { ServicesExceptionFilter } from './services-exception.filter.js';

@ApiTags('services')
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@UseFilters(ServicesExceptionFilter)
@Controller('services')
export class ServicesController {
  constructor(
    private readonly createService: CreateService,
    private readonly listServices: ListServices,
    private readonly getService: GetService,
    private readonly updateService: UpdateService,
    private readonly deleteService: DeleteService,
    private readonly authorizeImageUpload: AuthorizeImageUpload,
  ) {}

  @Roles(Role.PROVIDER)
  @Post()
  create(
    @User('id') providerId: string,
    @Body() dto: CreateServiceDto,
  ): Promise<ServiceEntity> {
    return this.createService.execute(providerId, dto);
  }

  @ApiOperation({
    summary: 'Autoriza o envio de uma imagem de serviço',
    description:
      'Devolve uma assinatura de curta duração para a app enviar a imagem diretamente ao Cloudinary (o ficheiro nunca passa pela API). Depois do envio, a app indica o endereço da imagem ao criar ou editar o serviço (`imageUrl`).',
  })
  @Roles(Role.PROVIDER)
  @HttpCode(HttpStatus.OK)
  @Post('image-signature')
  imageSignature(): UploadAuthorization {
    return this.authorizeImageUpload.execute();
  }

  @Get()
  list(@Query() query: ListServicesQueryDto): Promise<Page<ServiceEntity>> {
    return this.listServices.execute(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string): Promise<ServiceEntity> {
    return this.getService.execute(id);
  }

  @Roles(Role.PROVIDER)
  @Patch(':id')
  update(
    @User('id') providerId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceDto,
  ): Promise<ServiceEntity> {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Indica pelo menos um campo a alterar');
    }
    return this.updateService.execute(providerId, id, dto);
  }

  @Roles(Role.PROVIDER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id')
  async remove(
    @User('id') providerId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.deleteService.execute(providerId, id);
  }
}
