import type { ArgumentsHost } from '@nestjs/common';
import {
  BookableServiceNotFoundError,
  BookingNotActiveError,
  BookingNotFoundError,
  IdempotencyKeyReusedError,
  InsufficientBalanceError,
  InvalidScheduleError,
  ProviderBalanceLimitError,
} from '../domain/bookings.errors.js';
import {
  BookingsExceptionFilter,
  toHttpException,
} from './bookings-exception.filter.js';

describe('BookingsExceptionFilter', () => {
  it.each([
    [new BookableServiceNotFoundError(), 404],
    [new BookingNotFoundError(), 404],
    [new InsufficientBalanceError(), 422],
    [new ProviderBalanceLimitError(), 422],
    [new BookingNotActiveError(), 409],
    [new InvalidScheduleError(), 400],
    [new IdempotencyKeyReusedError(), 409],
  ])('traduz %s para HTTP %i', (error, status) => {
    expect(toHttpException(error).getStatus()).toBe(status);
    expect(toHttpException(error).message).toBe(error.message);
  });

  it('escreve o estado e a mensagem na resposta', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;

    new BookingsExceptionFilter().catch(new InsufficientBalanceError(), host);

    expect(status).toHaveBeenCalledWith(422);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Saldo insuficiente' }),
    );
  });
});
