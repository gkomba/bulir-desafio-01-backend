import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { CreatePayment } from '../../src/modules/payments/application/create-payment.use-case.js';
import { PrismaPaymentRepository } from '../../src/modules/payments/infrastructure/prisma-payment.repository.js';
import { SimulatedPaymentGateway } from '../../src/modules/payments/infrastructure/simulated-payment-gateway.js';
import { MAX_BALANCE_CENTS } from '../../src/modules/users/domain/user.repository.js';
import { PrismaUserRepository } from '../../src/modules/users/infrastructure/prisma-user.repository.js';
import { PrismaService } from '../../src/shared/database/prisma.service.js';

/**
 * Testes de integração contra um Postgres real, com as migrações aplicadas:
 *   DATABASE_URL=... npx prisma migrate deploy && npm run test:int
 */
const url = process.env.DATABASE_URL;

describe.skipIf(!url)('Pagamentos com Postgres real (concorrência)', () => {
  let prisma: PrismaService;
  let payments: PrismaPaymentRepository;
  let createPayment: CreatePayment;

  beforeAll(async () => {
    prisma = new PrismaService({
      getOrThrow: () => url,
    } as unknown as ConfigService);
    await prisma.$connect();
    payments = new PrismaPaymentRepository(prisma);
    createPayment = new CreatePayment(payments, new SimulatedPaymentGateway());
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const newClient = async (balanceCents = 0) => {
    const id = randomUUID();
    const user = await new PrismaUserRepository(prisma).create({
      fullName: `Teste ${id}`,
      nif: id.replace(/-/g, '').slice(0, 14),
      email: `${id}@int.test`,
      passwordHash: 'hash',
      role: 'CLIENT',
    });
    if (balanceCents > 0) {
      await prisma.user.update({
        where: { id: user.id },
        data: { balanceCents },
      });
    }
    return user;
  };

  const balanceOf = async (id: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { id } })).balanceCents;

  it('aprovado: credita o saldo e guarda o pagamento', async () => {
    const client = await newClient(500);
    const { payment } = await createPayment.execute(client.id, {
      amountCents: 10_000,
      method: 'CARD',
    });

    expect(payment.status).toBe('SUCCEEDED');
    expect(payment.gatewayReference).toMatch(/^SIM-/);
    expect(await balanceOf(client.id)).toBe(10_500);
    const stored = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(stored).toMatchObject({ status: 'SUCCEEDED', amountCents: 10_000 });
    expect(stored.settledAt).toBeInstanceOf(Date);
  });

  it('recusado: fica FAILED e o saldo não muda', async () => {
    const client = await newClient(500);
    const { payment } = await createPayment.execute(client.id, {
      amountCents: 10_000,
      method: 'CARD',
      simulation: 'DECLINED',
    });
    expect(payment).toMatchObject({
      status: 'FAILED',
      failureReason: 'DECLINED_BY_ISSUER',
    });
    expect(await balanceOf(client.id)).toBe(500);
  });

  it('10 pedidos em paralelo com a mesma Idempotency-Key: um pagamento, um crédito', async () => {
    const client = await newClient();
    const run = () =>
      createPayment.execute(client.id, {
        amountCents: 10_000,
        method: 'CARD',
        idempotencyKey: 'mesma-chave',
      });

    const results = await Promise.all(Array.from({ length: 10 }, run));

    expect(new Set(results.map((r) => r.payment.id)).size).toBe(1);
    expect(results.filter((r) => !r.replayed)).toHaveLength(1);
    expect(await balanceOf(client.id)).toBe(10_000);
    expect(await prisma.payment.count({ where: { userId: client.id } })).toBe(
      1,
    );
  });

  it('liquidar o mesmo pagamento 8 vezes em paralelo credita uma só vez', async () => {
    const client = await newClient();
    const { payment } = await payments.create({
      userId: client.id,
      amountCents: 10_000,
      method: 'CARD',
      idempotencyKey: null,
    });

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        payments.settle(payment.id, 'SIM-X', new Date()),
      ),
    );

    expect(results.filter((r) => r.status === 'settled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'not_pending')).toHaveLength(7);
    expect(await balanceOf(client.id)).toBe(10_000);
  });

  it('pagamentos em paralelo nunca passam do limite de saldo', async () => {
    const client = await newClient();
    const chunk = MAX_BALANCE_CENTS / 4;

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        createPayment.execute(client.id, {
          amountCents: chunk,
          method: 'CARD',
        }),
      ),
    );

    expect(
      results.filter((r) => r.payment.status === 'SUCCEEDED'),
    ).toHaveLength(4);
    const failed = results.filter((r) => r.payment.status === 'FAILED');
    expect(failed).toHaveLength(4);
    expect(
      failed.every((r) => r.payment.failureReason === 'BALANCE_LIMIT_EXCEEDED'),
    ).toBe(true);
    expect(await balanceOf(client.id)).toBe(MAX_BALANCE_CENTS);
  });

  it('um pagamento que ultrapassa o limite fica FAILED e não credita nada', async () => {
    const client = await newClient(MAX_BALANCE_CENTS - 99);
    const { payment } = await createPayment.execute(client.id, {
      amountCents: 100,
      method: 'CARD',
    });
    expect(payment).toMatchObject({
      status: 'FAILED',
      failureReason: 'BALANCE_LIMIT_EXCEEDED',
      gatewayReference: null,
    });
    expect(await balanceOf(client.id)).toBe(MAX_BALANCE_CENTS - 99);
  });

  it('a base de dados recusa um valor de pagamento não positivo', async () => {
    const client = await newClient();
    await expect(
      prisma.$executeRaw`INSERT INTO payments (id, "userId", "amountCents", method, status, "updatedAt") VALUES (${randomUUID()}, ${client.id}, 0, 'CARD', 'PENDING', now())`,
    ).rejects.toThrow();
  });
});
