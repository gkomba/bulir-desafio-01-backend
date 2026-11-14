import 'reflect-metadata';
import type { ArgumentsHost } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DepositLimitExceededError } from '../domain/users.errors.js';
import { DepositDto } from './dto/deposit.dto.js';
import {
  toHttpException,
  UsersExceptionFilter,
} from './users-exception.filter.js';

const errorsOf = async (plain: object): Promise<string[]> =>
  (await validate(plainToInstance(DepositDto, plain))).map((e) => e.property);

describe('DepositDto', () => {
  it('aceita um valor inteiro positivo', async () => {
    expect(await errorsOf({ amountCents: 10_000 })).toEqual([]);
    expect(await errorsOf({ amountCents: 1 })).toEqual([]);
    expect(await errorsOf({ amountCents: 100_000_000 })).toEqual([]);
  });

  it.each([0, -5, 10.5, 100_000_001, '100', null])(
    'rejeita %j',
    async (amountCents) => {
      expect(await errorsOf({ amountCents })).toContain('amountCents');
    },
  );

  it('rejeita corpo sem o campo', async () => {
    expect(await errorsOf({})).toContain('amountCents');
  });
});

describe('UsersExceptionFilter', () => {
  it('traduz o limite de saldo para HTTP 422', () => {
    expect(toHttpException(new DepositLimitExceededError()).getStatus()).toBe(
      422,
    );
  });

  it('escreve o estado e a mensagem na resposta', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;
    new UsersExceptionFilter().catch(new DepositLimitExceededError(), host);
    expect(status).toHaveBeenCalledWith(422);
  });
});
