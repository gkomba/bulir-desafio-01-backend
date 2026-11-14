import type { ArgumentsHost } from '@nestjs/common';
import {
  IdempotencyKeyReusedError,
  PaymentNotFoundError,
} from '../domain/payments.errors.js';
import {
  PaymentsExceptionFilter,
  toHttpException,
} from './payments-exception.filter.js';

describe('PaymentsExceptionFilter', () => {
  it.each([
    [new PaymentNotFoundError(), 404],
    [new IdempotencyKeyReusedError(), 409],
  ])('traduz %s para HTTP %i', (error, status) => {
    expect(toHttpException(error).getStatus()).toBe(status);
  });

  it('escreve o estado e a mensagem na resposta', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;
    new PaymentsExceptionFilter().catch(new PaymentNotFoundError(), host);
    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Pagamento não encontrado' }),
    );
  });
});
