import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  DepositLimitExceededError,
  UsersDomainError,
} from '../domain/users.errors.js';

/** Traduz os erros de domínio para respostas HTTP. */
export function toHttpException(error: UsersDomainError): HttpException {
  if (error instanceof DepositLimitExceededError) {
    return new UnprocessableEntityException(error.message);
  }
  return new HttpException(error.message, 500);
}

@Catch(UsersDomainError)
export class UsersExceptionFilter implements ExceptionFilter {
  catch(error: UsersDomainError, host: ArgumentsHost): void {
    const exception = toHttpException(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(exception.getStatus())
      .json(exception.getResponse());
  }
}
