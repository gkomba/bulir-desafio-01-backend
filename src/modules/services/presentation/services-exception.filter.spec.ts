import type { ArgumentsHost } from '@nestjs/common';
import {
  NotServiceOwnerError,
  ServiceNotFoundError,
} from '../domain/services.errors.js';
import {
  ServicesExceptionFilter,
  toHttpException,
} from './services-exception.filter.js';

describe('ServicesExceptionFilter', () => {
  it.each([
    [new ServiceNotFoundError(), 404],
    [new NotServiceOwnerError(), 403],
  ])('traduz %s para HTTP %i', (error, status) => {
    expect(toHttpException(error).getStatus()).toBe(status);
  });

  it('escreve o estado e a mensagem na resposta', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;

    new ServicesExceptionFilter().catch(new ServiceNotFoundError(), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Serviço não encontrado' }),
    );
  });
});
