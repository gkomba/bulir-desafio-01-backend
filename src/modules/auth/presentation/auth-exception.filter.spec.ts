import type { ArgumentsHost, HttpException } from '@nestjs/common';
import {
  AuthDomainError,
  EmailOrNifAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidNifForRoleError,
  InvalidResetTokenError,
  InvalidSessionError,
  UserNotFoundError,
} from '../domain/auth.errors.js';
import {
  AuthExceptionFilter,
  toHttpException,
} from './auth-exception.filter.js';

describe('AuthExceptionFilter', () => {
  it.each([
    [new EmailOrNifAlreadyRegisteredError(), 409],
    [new InvalidCredentialsError(), 401],
    [new InvalidSessionError(), 401],
    [new InvalidResetTokenError(), 400],
    [new InvalidNifForRoleError('CLIENT'), 400],
    [new InvalidNifForRoleError('PROVIDER'), 400],
    [new UserNotFoundError(), 404],
  ])('traduz %s para HTTP %i', (error, status) => {
    const http: HttpException = toHttpException(error);
    expect(http.getStatus()).toBe(status);
    expect(http.message).toBe(error.message);
  });

  it('escreve o estado e o corpo na resposta', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;

    new AuthExceptionFilter().catch(new InvalidCredentialsError(), host);

    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Credenciais inválidas' }),
    );
  });

  it('o nome do erro é o da classe', () => {
    expect(new InvalidSessionError()).toBeInstanceOf(AuthDomainError);
    expect(new InvalidSessionError().name).toBe('InvalidSessionError');
  });
});
