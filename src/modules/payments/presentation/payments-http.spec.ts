import 'reflect-metadata';
import type { ArgumentsHost } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  IdempotencyKeyReusedError,
  PaymentNotFoundError,
} from '../domain/payments.errors.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { ListPaymentsQueryDto } from './dto/list-payments.query.js';
import { toPaymentResponse } from './payment.response.js';
import {
  PaymentsExceptionFilter,
  toHttpException,
} from './payments-exception.filter.js';

const errorsOf = async <T extends object>(
  cls: new () => T,
  plain: object,
): Promise<string[]> =>
  (await validate(plainToInstance(cls, plain))).map((e) => e.property);

describe('CreatePaymentDto', () => {
  const valid = { amountCents: 10_000, method: 'CARD' };

  it('aceita um pedido válido, com ou sem cenário', async () => {
    expect(await errorsOf(CreatePaymentDto, valid)).toEqual([]);
    expect(
      await errorsOf(CreatePaymentDto, { ...valid, testScenario: 'DECLINED' }),
    ).toEqual([]);
  });

  it.each([
    ['valor zero', { amountCents: 0 }, 'amountCents'],
    ['valor negativo', { amountCents: -1 }, 'amountCents'],
    ['valor decimal', { amountCents: 10.5 }, 'amountCents'],
    ['valor em texto', { amountCents: '100' }, 'amountCents'],
    ['valor acima do limite', { amountCents: 100_000_001 }, 'amountCents'],
    ['método desconhecido', { method: 'PAYPAL' }, 'method'],
    ['método em falta', { method: undefined }, 'method'],
    ['cenário desconhecido', { testScenario: 'EXPLODE' }, 'testScenario'],
  ])('rejeita %s', async (_name, override, field) => {
    expect(
      await errorsOf(CreatePaymentDto, { ...valid, ...override }),
    ).toContain(field);
  });

  it('aceita os limites do valor (1 e 100 000 000)', async () => {
    expect(
      await errorsOf(CreatePaymentDto, { ...valid, amountCents: 1 }),
    ).toEqual([]);
    expect(
      await errorsOf(CreatePaymentDto, { ...valid, amountCents: 100_000_000 }),
    ).toEqual([]);
  });
});

describe('ListPaymentsQueryDto', () => {
  it('usa página 1 e 20 por página por defeito', () => {
    expect(plainToInstance(ListPaymentsQueryDto, {})).toMatchObject({
      page: 1,
      pageSize: 20,
    });
  });

  it.each([
    [{ status: 'ATIVO' }, 'status'],
    [{ page: '0' }, 'page'],
    [{ pageSize: '101' }, 'pageSize'],
  ])('rejeita %j', async (query, field) => {
    expect(await errorsOf(ListPaymentsQueryDto, query)).toContain(field);
  });
});

describe('toPaymentResponse', () => {
  it('não expõe a chave de idempotência', () => {
    const now = new Date();
    const response = toPaymentResponse({
      id: 'p1',
      userId: 'u1',
      amountCents: 1,
      method: 'CARD',
      status: 'SUCCEEDED',
      failureReason: null,
      gatewayReference: 'SIM-1',
      idempotencyKey: 'segredo',
      settledAt: now,
      createdAt: now,
      updatedAt: now,
    });
    expect(response).not.toHaveProperty('idempotencyKey');
    expect(response).toHaveProperty('gatewayReference', 'SIM-1');
  });
});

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
