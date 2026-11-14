import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { PrismaBookingRepository } from '../../src/modules/bookings/infrastructure/prisma-booking.repository.js';
import { PrismaServiceRepository } from '../../src/modules/services/infrastructure/prisma-service.repository.js';
import { PrismaUserRepository } from '../../src/modules/users/infrastructure/prisma-user.repository.js';
import { MAX_BALANCE_CENTS } from '../../src/modules/users/domain/user.repository.js';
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
      nif: id.replace(/-/g, '').slice(0, 14),
      email: `${id}@int.test`,
      passwordHash: 'hash',
      role,
    });
    if (balanceCents > 0) await users.deposit(user.id, balanceCents);
    return user;
  };

  const balanceOf = async (id: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { id } })).balanceCents;

  const setup = async (clientBalance: number, price = 10_000) => {
    const client = await newUser('CLIENT', clientBalance);
    const provider = await newUser('PROVIDER');
    const service = await services.create({
      providerId: provider.id,
      name: 'Serviço de teste',
      description: 'd',
      priceCents: price,
    });
    const place = () =>
      bookings.place({
        clientId: client.id,
        providerId: provider.id,
        serviceId: service.id,
        serviceName: service.name,
        priceCents: price,
        scheduledAt: new Date(Date.now() + 86_400_000),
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

  it('depósitos em paralelo nunca passam do limite de saldo', async () => {
    const client = await newUser('CLIENT');
    const chunk = MAX_BALANCE_CENTS / 4;

    const results = await Promise.all(
      Array.from({ length: 8 }, () => users.deposit(client.id, chunk)),
    );

    expect(results.filter((r) => r !== null)).toHaveLength(4);
    expect(await balanceOf(client.id)).toBe(MAX_BALANCE_CENTS);
  });

  it('a base de dados recusa saldo negativo, mesmo contornando o código', async () => {
    const client = await newUser('CLIENT', 100);
    await expect(
      prisma.$executeRaw`UPDATE users SET "balanceCents" = -1 WHERE id = ${client.id}`,
    ).rejects.toThrow();
    expect(await balanceOf(client.id)).toBe(100);
  });
});
