import {
  ArgumentsHost,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  IdempotencyKeyReusedError,
  PaymentNotFoundError,
  PaymentsDomainError,
} from '../domain/payments.errors.js';

/** Traduz os erros de domínio para respostas HTTP. */
export function toHttpException(error: PaymentsDomainError): HttpException {
  if (error instanceof PaymentNotFoundError) {
    return new NotFoundException(error.message);
  }
  if (error instanceof IdempotencyKeyReusedError) {
    return new ConflictException(error.message);
  }
  return new HttpException(error.message, 500);
}

@Catch(PaymentsDomainError)
export class PaymentsExceptionFilter implements ExceptionFilter {
  catch(error: PaymentsDomainError, host: ArgumentsHost): void {
    const exception = toHttpException(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(exception.getStatus())
      .json(exception.getResponse());
  }
}
