import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  AuthDomainError,
  EmailOrNifAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidNifForRoleError,
  InvalidResetTokenError,
  InvalidSessionError,
  UserNotFoundError,
} from '../domain/auth.errors.js';

/** Traduz os erros de domínio para respostas HTTP. */
export function toHttpException(error: AuthDomainError): HttpException {
  if (error instanceof EmailOrNifAlreadyRegisteredError) {
    return new ConflictException(error.message);
  }
  if (
    error instanceof InvalidCredentialsError ||
    error instanceof InvalidSessionError
  ) {
    return new UnauthorizedException(error.message);
  }
  if (
    error instanceof InvalidResetTokenError ||
    error instanceof InvalidNifForRoleError
  ) {
    return new BadRequestException(error.message);
  }
  if (error instanceof UserNotFoundError) {
    return new NotFoundException(error.message);
  }
  return new BadRequestException(error.message);
}

@Catch(AuthDomainError)
export class AuthExceptionFilter implements ExceptionFilter {
  catch(error: AuthDomainError, host: ArgumentsHost): void {
    const exception = toHttpException(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(exception.getStatus())
      .json(exception.getResponse());
  }
}
