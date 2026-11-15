import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { MAX_BALANCE_CENTS } from '../../src/modules/users/domain/user.repository.js';
import { PrismaBookingRepository } from '../../src/modules/bookings/infrastructure/prisma-booking.repository.js';
import { PrismaServiceRepository } from '../../src/modules/services/infrastructure/prisma-service.repository.js';
import { PrismaUserRepository } from '../../src/modules/users/infrastructure/prisma-user.repository.js';
import { PrismaService } from '../../src/shared/database/prisma.service.js';

/**
 * Testes de integração contra um Postgres real, com as migrações aplicadas:
 *   DATABASE_URL=... npx prisma migrate deploy && npm run test:int
 * Usam uma base de dados descartável: criam utilizadores com e-mails únicos.
 */
const url = process.env.DATABASE_URL;

describe.skipIf(!url)('Reservas com Postgres real (concorrência)', () => {
  let prisma: PrismaService;
  let users: PrismaUserRepository;
  let services: PrismaServiceRepository;
  let bookings: PrismaBookingRepository;

  beforeAll(async () => {
    prisma = new PrismaService({
      getOrThrow: () => url,
    } as unknown as ConfigService);
    await prisma.$connect();
    users = new PrismaUserRepository(prisma);
    services = new PrismaServiceRepository(prisma);
    bookings = new PrismaBookingRepository(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const newUser = async (role: 'CLIENT' | 'PROVIDER', balanceCents = 0) => {
    const id = randomUUID();
    const user = await users.create({
      fullName: `Teste ${id}`,
      nif: role === 'PROVIDER' ? id.replace(/-/g, '').slice(0, 14) : null,
      email: `${id}@int.test`,
      passwordHash: 'hash',
      role,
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
    Number(
      (await prisma.user.findUniqueOrThrow({ where: { id } })).balanceCents,
    );

  const setup = async (clientBalance: number, price = 10_000) => {
    const client = await newUser('CLIENT', clientBalance);
    const provider = await newUser('PROVIDER');
    const service = await services.create({
      providerId: provider.id,
      name: 'Serviço de teste',
      description: 'd',
      priceCents: price,
      category: 'OTHER',
      imageUrl: null,
    });
    const place = () =>
      bookings.place({
        clientId: client.id,
        providerId: provider.id,
        serviceId: service.id,
        serviceName: service.name,
        priceCents: price,
        scheduledAt: new Date(Date.now() + 86_400_000),
        idempotencyKey: null,
      });
    return { client, provider, service, place };
  };

  it('10 reservas em paralelo com saldo para uma: só uma passa', async () => {
    const { client, provider, place } = await setup(10_000);

    const results = await Promise.all(Array.from({ length: 10 }, place));

    expect(results.filter((r) => r.status === 'placed')).toHaveLength(1);
    expect(
      results.filter((r) => r.status === 'insufficient_balance'),
    ).toHaveLength(9);
    expect(await balanceOf(client.id)).toBe(0);
    expect(await balanceOf(provider.id)).toBe(10_000);
    expect(await prisma.booking.count({ where: { clientId: client.id } })).toBe(
      1,
    );
  });

  it('10 reservas em paralelo com saldo para 3: passam exatamente 3', async () => {
    const { client, provider, place } = await setup(30_000);

    const results = await Promise.all(Array.from({ length: 10 }, place));

    expect(results.filter((r) => r.status === 'placed')).toHaveLength(3);
    expect(await balanceOf(client.id)).toBe(0);
    expect(await balanceOf(provider.id)).toBe(30_000);
    expect(await prisma.booking.count({ where: { clientId: client.id } })).toBe(
      3,
    );
  });

  it('8 cancelamentos em paralelo da mesma reserva: o valor volta uma só vez', async () => {
    const { client, provider, place } = await setup(10_000);
    const placed = await place();
    if (placed.status !== 'placed') throw new Error('reserva não criada');

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        bookings.cancel(placed.booking.id, new Date()),
      ),
    );

    expect(results.filter((r) => r.status === 'done')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'not_active')).toHaveLength(7);
    expect(await balanceOf(client.id)).toBe(10_000);
    expect(await balanceOf(provider.id)).toBe(0);
  });

  it('cancelar e concluir ao mesmo tempo: só um ganha e o dinheiro fica coerente', async () => {
    for (let round = 0; round < 10; round++) {
      const { client, provider, place } = await setup(10_000);
      const placed = await place();
      if (placed.status !== 'placed') throw new Error('reserva não criada');
      const id = placed.booking.id;

      const [cancel, complete] = await Promise.all([
        bookings.cancel(id, new Date()),
        bookings.complete(id, new Date()),
      ]);

      expect(
        [cancel.status, complete.status].filter((s) => s === 'done'),
      ).toHaveLength(1);
      const final = await prisma.booking.findUniqueOrThrow({ where: { id } });
      if (final.status === 'CANCELLED') {
        expect(await balanceOf(client.id)).toBe(10_000);
        expect(await balanceOf(provider.id)).toBe(0);
      } else {
        expect(final.status).toBe('COMPLETED');
        expect(await balanceOf(client.id)).toBe(0);
        expect(await balanceOf(provider.id)).toBe(10_000);
      }
    }
  });

  it('o dinheiro total nunca muda, aconteça o que acontecer', async () => {
    const { client, provider, place } = await setup(100_000);

    const placed = await Promise.all(Array.from({ length: 6 }, place));
    const ids = placed.flatMap((r) =>
      r.status === 'placed' ? [r.booking.id] : [],
    );
    await Promise.all(
      ids
        .slice(0, 3)
        .flatMap((id) => [
          bookings.cancel(id, new Date()),
          bookings.cancel(id, new Date()),
        ]),
    );

    expect((await balanceOf(client.id)) + (await balanceOf(provider.id))).toBe(
      100_000,
    );
  });

  it('reagendar só funciona em reservas ativas', async () => {
    const { place } = await setup(10_000);
    const placed = await place();
    if (placed.status !== 'placed') throw new Error('reserva não criada');
    const next = new Date(Date.now() + 2 * 86_400_000);

    const first = await bookings.reschedule(placed.booking.id, next);
    expect(first.status).toBe('done');

    await bookings.cancel(placed.booking.id, new Date());
    expect((await bookings.reschedule(placed.booking.id, next)).status).toBe(
      'not_active',
    );
  });

  it('a base de dados recusa saldo negativo, mesmo contornando o código', async () => {
    const client = await newUser('CLIENT', 100);
    await expect(
      prisma.$executeRaw`UPDATE users SET "balanceCents" = -1 WHERE id = ${client.id}`,
    ).rejects.toThrow();
    expect(await balanceOf(client.id)).toBe(100);
  });

  describe('Idempotency-Key', () => {
    const placeWithKey = (
      ctx: Awaited<ReturnType<typeof setup>>,
      idempotencyKey: string,
    ) =>
      bookings.place({
        clientId: ctx.client.id,
        providerId: ctx.provider.id,
        serviceId: ctx.service.id,
        serviceName: ctx.service.name,
        priceCents: 10_000,
        scheduledAt: new Date(Date.now() + 86_400_000),
        idempotencyKey,
      });

    it('10 pedidos em paralelo com a mesma chave: uma reserva e uma só cobrança', async () => {
      const ctx = await setup(50_000);

      const results = await Promise.all(
        Array.from({ length: 10 }, () => placeWithKey(ctx, 'mesma-chave')),
      );

      expect(results.filter((r) => r.status === 'placed')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'replayed')).toHaveLength(9);
      expect(
        new Set(
          results.map((r) => (r as { booking: { id: string } }).booking.id),
        ).size,
      ).toBe(1);
      expect(await balanceOf(ctx.client.id)).toBe(40_000);
      expect(await balanceOf(ctx.provider.id)).toBe(10_000);
      expect(
        await prisma.booking.count({ where: { clientId: ctx.client.id } }),
      ).toBe(1);
    });

    it('os pedidos repetidos revertem o débito e o crédito que tinham feito', async () => {
      const ctx = await setup(50_000);
      await placeWithKey(ctx, 'k');
      const again = await Promise.all(
        Array.from({ length: 5 }, () => placeWithKey(ctx, 'k')),
      );

      expect(again.every((r) => r.status === 'replayed')).toBe(true);
      // Se a transação perdedora não tivesse revertido, o saldo estaria abaixo de 40 000.
      expect(await balanceOf(ctx.client.id)).toBe(40_000);
      expect(
        (await balanceOf(ctx.client.id)) + (await balanceOf(ctx.provider.id)),
      ).toBe(50_000);
    });

    it('chaves diferentes em paralelo continuam limitadas pelo saldo', async () => {
      const ctx = await setup(30_000);
      const results = await Promise.all(
        Array.from({ length: 10 }, (_, i) => placeWithKey(ctx, `chave-${i}`)),
      );
      expect(results.filter((r) => r.status === 'placed')).toHaveLength(3);
      expect(
        results.filter((r) => r.status === 'insufficient_balance'),
      ).toHaveLength(7);
      expect(await balanceOf(ctx.client.id)).toBe(0);
    });

    it('findByIdempotencyKey encontra a reserva do cliente e não a de outro', async () => {
      const ctx = await setup(50_000);
      await placeWithKey(ctx, 'minha');
      expect(
        await bookings.findByIdempotencyKey(ctx.client.id, 'minha'),
      ).not.toBeNull();
      expect(
        await bookings.findByIdempotencyKey(ctx.client.id, 'outra'),
      ).toBeNull();
      const stranger = await newUser('CLIENT');
      expect(
        await bookings.findByIdempotencyKey(stranger.id, 'minha'),
      ).toBeNull();
    });

    it('a mesma chave de dois clientes é independente', async () => {
      const a = await setup(50_000);
      const b = await setup(50_000);
      expect((await placeWithKey(a, 'k')).status).toBe('placed');
      expect((await placeWithKey(b, 'k')).status).toBe('placed');
    });
  });

  describe('teto de saldo do prestador (50 000 000,00 Kz)', () => {
    const setBalance = (id: string, balanceCents: number) =>
      prisma.user.update({ where: { id }, data: { balanceCents } });

    const placeFor = (
      clientId: string,
      ctx: Awaited<ReturnType<typeof setup>>,
    ) =>
      bookings.place({
        clientId,
        providerId: ctx.provider.id,
        serviceId: ctx.service.id,
        serviceName: ctx.service.name,
        priceCents: 10_000,
        scheduledAt: new Date(Date.now() + 86_400_000),
        idempotencyKey: null,
      });

    it('recusa quando o prestador passaria do teto e reverte o débito do cliente', async () => {
      const ctx = await setup(50_000);
      await setBalance(ctx.provider.id, MAX_BALANCE_CENTS - 9_999);

      const result = await ctx.place();

      expect(result.status).toBe('provider_balance_limit');
      expect(await balanceOf(ctx.client.id)).toBe(50_000);
      expect(await balanceOf(ctx.provider.id)).toBe(MAX_BALANCE_CENTS - 9_999);
      expect(
        await prisma.booking.count({ where: { clientId: ctx.client.id } }),
      ).toBe(0);
    });

    it('aceita quando o prestador fica exatamente no teto (acima de 2^31)', async () => {
      const ctx = await setup(50_000);
      await setBalance(ctx.provider.id, MAX_BALANCE_CENTS - 10_000);

      expect((await ctx.place()).status).toBe('placed');
      expect(await balanceOf(ctx.provider.id)).toBe(5_000_000_000);
    });

    it('10 reservas em paralelo de clientes diferentes: só cabem as que não passam do teto', async () => {
      const ctx = await setup(0);
      await setBalance(ctx.provider.id, MAX_BALANCE_CENTS - 30_000); // cabem 3
      const clients = await Promise.all(
        Array.from({ length: 10 }, () => newUser('CLIENT', 10_000)),
      );

      const results = await Promise.all(
        clients.map((c) => placeFor(c.id, ctx)),
      );

      expect(results.filter((r) => r.status === 'placed')).toHaveLength(3);
      expect(
        results.filter((r) => r.status === 'provider_balance_limit'),
      ).toHaveLength(7);
      expect(await balanceOf(ctx.provider.id)).toBe(MAX_BALANCE_CENTS);
      // Os 7 clientes recusados ficam com o saldo intacto: o débito foi revertido.
      const balances = await Promise.all(clients.map((c) => balanceOf(c.id)));
      expect(balances.filter((b) => b === 0)).toHaveLength(3);
      expect(balances.filter((b) => b === 10_000)).toHaveLength(7);
    });

    it('o reembolso de um cancelamento não é limitado: o cliente no teto recebe e fica acima', async () => {
      const ctx = await setup(10_000);
      const placed = await ctx.place();
      if (placed.status !== 'placed') throw new Error('reserva não criada');
      await setBalance(ctx.client.id, MAX_BALANCE_CENTS);

      const cancelled = await bookings.cancel(placed.booking.id, new Date());

      expect(cancelled.status).toBe('done');
      expect(await balanceOf(ctx.client.id)).toBe(MAX_BALANCE_CENTS + 10_000);
    });

    it('o dinheiro total nunca muda, mesmo com recusas por causa do teto', async () => {
      const ctx = await setup(100_000);
      await setBalance(ctx.provider.id, MAX_BALANCE_CENTS - 40_000); // cabem 4
      const before =
        (await balanceOf(ctx.client.id)) + (await balanceOf(ctx.provider.id));

      await Promise.all(Array.from({ length: 10 }, () => ctx.place()));

      const after =
        (await balanceOf(ctx.client.id)) + (await balanceOf(ctx.provider.id));
      expect(after).toBe(before);
      expect(await balanceOf(ctx.provider.id)).toBeLessThanOrEqual(
        MAX_BALANCE_CENTS,
      );
    });
  });
});
