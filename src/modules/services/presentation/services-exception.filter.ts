import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  BadRequestException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ImageUploadsUnavailableError,
  InvalidServiceImageError,
  NotServiceOwnerError,
  ServiceNotFoundError,
  ServicesDomainError,
} from '../domain/services.errors.js';

/** Traduz os erros de domínio para respostas HTTP. */
export function toHttpException(error: ServicesDomainError): HttpException {
  if (error instanceof ServiceNotFoundError) {
    return new NotFoundException(error.message);
  }
  if (error instanceof InvalidServiceImageError) {
    return new BadRequestException(error.message);
  }
  if (error instanceof ImageUploadsUnavailableError) {
    return new ServiceUnavailableException(error.message);
  }
  if (error instanceof NotServiceOwnerError) {
    return new ForbiddenException(error.message);
  }
  return new HttpException(error.message, 500);
}

@Catch(ServicesDomainError)
export class ServicesExceptionFilter implements ExceptionFilter {
  catch(error: ServicesDomainError, host: ArgumentsHost): void {
    const exception = toHttpException(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(exception.getStatus())
      .json(exception.getResponse());
  }
}
