import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  BookableServiceNotFoundError,
  BookingNotActiveError,
  BookingNotFoundError,
  BookingsDomainError,
  IdempotencyKeyReusedError,
  InsufficientBalanceError,
  InvalidScheduleError,
  ProviderBalanceLimitError,
} from '../domain/bookings.errors.js';

/** Traduz os erros de domínio para respostas HTTP. */
export function toHttpException(error: BookingsDomainError): HttpException {
  if (
    error instanceof BookingNotFoundError ||
    error instanceof BookableServiceNotFoundError
  ) {
    return new NotFoundException(error.message);
  }
  if (
    error instanceof InsufficientBalanceError ||
    error instanceof ProviderBalanceLimitError
  ) {
    return new UnprocessableEntityException(error.message);
  }
  if (
    error instanceof BookingNotActiveError ||
    error instanceof IdempotencyKeyReusedError
  ) {
    return new ConflictException(error.message);
  }
  if (error instanceof InvalidScheduleError) {
    return new BadRequestException(error.message);
  }
  return new HttpException(error.message, 500);
}

@Catch(BookingsDomainError)
export class BookingsExceptionFilter implements ExceptionFilter {
  catch(error: BookingsDomainError, host: ArgumentsHost): void {
    const exception = toHttpException(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(exception.getStatus())
      .json(exception.getResponse());
  }
}
