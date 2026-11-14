import {
  BookableServiceNotFoundError,
  IdempotencyKeyReusedError,
  InsufficientBalanceError,
  InvalidScheduleError,
  ProviderBalanceLimitError,
} from '../domain/bookings.errors.js';
import { MAX_BALANCE_CENTS } from '../../users/domain/user.repository.js';
import {
  type BookingsContext,
  createBookingsContext,
  inHours,
} from '../testing/bookings-test-context.js';

describe('PlaceBooking', () => {
  let ctx: BookingsContext;
  beforeEach(() => {
    ctx = createBookingsContext();
  });

  it('debita o cliente, credita o prestador e confirma a reserva', async () => {
    const client = await ctx.newClient(50_000);
    const provider = await ctx.newProvider();
    const service = await ctx.newService(provider.id, 10_000);

    const booking = await ctx.placeBooking.execute(client.id, {
      serviceId: service.id,
      scheduledAt: inHours(24),
    });

    expect(booking).toMatchObject({
      clientId: client.id,
      providerId: provider.id,
      serviceId: service.id,
      priceCents: 10_000,
      status: 'CONFIRMED',
    });
    expect(await ctx.users.balanceOf(client.id)).toBe(40_000);
    expect(await ctx.users.balanceOf(provider.id)).toBe(10_000);
  });

  it('aceita quando o saldo é exatamente igual ao preço', async () => {
    const client = await ctx.newClient(10_000);
    const service = await ctx.newService((await ctx.newProvider()).id, 10_000);
    await ctx.placeBooking.execute(client.id, {
      serviceId: service.id,
      scheduledAt: inHours(1),
    });
    expect(await ctx.users.balanceOf(client.id)).toBe(0);
  });

  it('rejeita com 1 cêntimo a menos e não mexe em nenhum saldo', async () => {
    const client = await ctx.newClient(9_999);
    const provider = await ctx.newProvider();
    const service = await ctx.newService(provider.id, 10_000);

    await expect(
      ctx.placeBooking.execute(client.id, {
        serviceId: service.id,
        scheduledAt: inHours(1),
      }),
    ).rejects.toBeInstanceOf(InsufficientBalanceError);

    expect(await ctx.users.balanceOf(client.id)).toBe(9_999);
    expect(await ctx.users.balanceOf(provider.id)).toBe(0);
    expect((await ctx.bookings.list({ page: 1, pageSize: 10 })).total).toBe(0);
  });

  it('rejeita data no passado ou no momento atual, sem cobrar', async () => {
    const client = await ctx.newClient(50_000);
    const service = await ctx.newService((await ctx.newProvider()).id);
    for (const scheduledAt of [inHours(-1), new Date()]) {
      await expect(
        ctx.placeBooking.execute(client.id, {
          serviceId: service.id,
          scheduledAt,
        }),
      ).rejects.toBeInstanceOf(InvalidScheduleError);
    }
    expect(await ctx.users.balanceOf(client.id)).toBe(50_000);
  });

  it('rejeita serviço inexistente e serviço removido', async () => {
    const client = await ctx.newClient(50_000);
    const provider = await ctx.newProvider();
    const service = await ctx.newService(provider.id);

    await expect(
      ctx.placeBooking.execute(client.id, {
        serviceId: 'nao-existe',
        scheduledAt: inHours(1),
      }),
    ).rejects.toBeInstanceOf(BookableServiceNotFoundError);

    await ctx.services.softDelete(service.id);
    await expect(
      ctx.placeBooking.execute(client.id, {
        serviceId: service.id,
        scheduledAt: inHours(1),
      }),
    ).rejects.toBeInstanceOf(BookableServiceNotFoundError);
  });

  it('guarda o nome e o preço do momento, mesmo que o serviço mude depois', async () => {
    const client = await ctx.newClient(50_000);
    const provider = await ctx.newProvider();
    const service = await ctx.newService(provider.id, 10_000);
    const booking = await ctx.placeBooking.execute(client.id, {
      serviceId: service.id,
      scheduledAt: inHours(1),
    });

    await ctx.services.update(service.id, {
      name: 'Outro nome',
      priceCents: 99,
    });

    const stored = await ctx.getBooking.execute(
      { id: client.id, role: 'CLIENT' },
      booking.id,
    );
    expect(stored).toMatchObject({
      serviceName: 'Corte de cabelo',
      priceCents: 10_000,
    });
  });

  it('o dinheiro total do sistema não muda', async () => {
    const client = await ctx.newClient(50_000);
    const provider = await ctx.newProvider();
    const service = await ctx.newService(provider.id, 12_345);
    await ctx.placeBooking.execute(client.id, {
      serviceId: service.id,
      scheduledAt: inHours(1),
    });
    const total =
      (await ctx.users.balanceOf(client.id)) +
      (await ctx.users.balanceOf(provider.id));
    expect(total).toBe(50_000);
  });

  describe('Idempotency-Key', () => {
    const setup = async (balanceCents = 50_000, priceCents = 10_000) => {
      const client = await ctx.newClient(balanceCents);
      const provider = await ctx.newProvider();
      const service = await ctx.newService(provider.id, priceCents);
      const scheduledAt = inHours(24);
      return { client, provider, service, scheduledAt };
    };

    it('o mesmo pedido com a mesma chave devolve a mesma reserva e só cobra uma vez', async () => {
      const { client, provider, service, scheduledAt } = await setup();
      const input = {
        serviceId: service.id,
        scheduledAt,
        idempotencyKey: 'pedido-1',
      };

      const first = await ctx.placeBookingUseCase.execute(client.id, input);
      const second = await ctx.placeBookingUseCase.execute(client.id, input);

      expect(first.replayed).toBe(false);
      expect(second.replayed).toBe(true);
      expect(second.booking.id).toBe(first.booking.id);
      expect(await ctx.users.balanceOf(client.id)).toBe(40_000);
      expect(await ctx.users.balanceOf(provider.id)).toBe(10_000);
      expect((await ctx.bookings.list({ page: 1, pageSize: 10 })).total).toBe(
        1,
      );
    });

    it('sem chave, dois pedidos iguais são duas reservas', async () => {
      const { client, service, scheduledAt } = await setup();
      const input = { serviceId: service.id, scheduledAt };
      await ctx.placeBookingUseCase.execute(client.id, input);
      await ctx.placeBookingUseCase.execute(client.id, input);
      expect(await ctx.users.balanceOf(client.id)).toBe(30_000);
    });

    it('repetir devolve a reserva mesmo que o saldo já não chegue', async () => {
      const { client, service, scheduledAt } = await setup(10_000);
      const input = { serviceId: service.id, scheduledAt, idempotencyKey: 'k' };
      const first = await ctx.placeBookingUseCase.execute(client.id, input);
      expect(await ctx.users.balanceOf(client.id)).toBe(0);

      const second = await ctx.placeBookingUseCase.execute(client.id, input);
      expect(second).toMatchObject({ replayed: true });
      expect(second.booking.id).toBe(first.booking.id);
    });

    it('repetir devolve a reserva mesmo que a data já tenha passado', async () => {
      const { client, service, scheduledAt } = await setup();
      const input = { serviceId: service.id, scheduledAt, idempotencyKey: 'k' };
      const first = await ctx.placeBookingUseCase.execute(client.id, input);

      vi.useFakeTimers({ now: Date.now() + 48 * 3_600_000 });
      try {
        const second = await ctx.placeBookingUseCase.execute(client.id, input);
        expect(second.booking.id).toBe(first.booking.id);
      } finally {
        vi.useRealTimers();
      }
    });

    it('repetir depois de cancelar devolve a reserva cancelada, sem cobrar de novo', async () => {
      const { client, service, scheduledAt } = await setup();
      const input = { serviceId: service.id, scheduledAt, idempotencyKey: 'k' };
      const first = await ctx.placeBookingUseCase.execute(client.id, input);
      await ctx.cancelBooking.execute(client.id, first.booking.id);

      const second = await ctx.placeBookingUseCase.execute(client.id, input);
      expect(second.booking).toMatchObject({
        id: first.booking.id,
        status: 'CANCELLED',
      });
      expect(await ctx.users.balanceOf(client.id)).toBe(50_000);
    });

    it('a mesma chave com outro serviço ou outra data é rejeitada e não cobra', async () => {
      const { client, provider, service, scheduledAt } = await setup();
      await ctx.placeBookingUseCase.execute(client.id, {
        serviceId: service.id,
        scheduledAt,
        idempotencyKey: 'k',
      });
      const other = await ctx.newService(provider.id, 1_000);

      await expect(
        ctx.placeBookingUseCase.execute(client.id, {
          serviceId: other.id,
          scheduledAt,
          idempotencyKey: 'k',
        }),
      ).rejects.toBeInstanceOf(IdempotencyKeyReusedError);
      await expect(
        ctx.placeBookingUseCase.execute(client.id, {
          serviceId: service.id,
          scheduledAt: inHours(48),
          idempotencyKey: 'k',
        }),
      ).rejects.toBeInstanceOf(IdempotencyKeyReusedError);
      expect(await ctx.users.balanceOf(client.id)).toBe(40_000);
    });

    it('um pedido recusado por falta de saldo não "queima" a chave', async () => {
      const { client, service, scheduledAt } = await setup(5_000);
      const input = { serviceId: service.id, scheduledAt, idempotencyKey: 'k' };
      await expect(
        ctx.placeBookingUseCase.execute(client.id, input),
      ).rejects.toBeInstanceOf(InsufficientBalanceError);

      await ctx.users.setBalance(client.id, 10_000);
      const retry = await ctx.placeBookingUseCase.execute(client.id, input);
      expect(retry.replayed).toBe(false);
      expect(await ctx.users.balanceOf(client.id)).toBe(0);
    });

    it('chaves iguais de clientes diferentes não se misturam', async () => {
      const { client, service, scheduledAt } = await setup();
      const other = await ctx.newClient(50_000);
      const input = { serviceId: service.id, scheduledAt, idempotencyKey: 'k' };
      await ctx.placeBookingUseCase.execute(client.id, input);
      const second = await ctx.placeBookingUseCase.execute(other.id, input);
      expect(second.replayed).toBe(false);
      expect(await ctx.users.balanceOf(other.id)).toBe(40_000);
    });

    it('a chave não aparece nos erros de validação da data: o pedido novo com data passada continua a falhar', async () => {
      const { client, service } = await setup();
      await expect(
        ctx.placeBookingUseCase.execute(client.id, {
          serviceId: service.id,
          scheduledAt: inHours(-1),
          idempotencyKey: 'k',
        }),
      ).rejects.toBeInstanceOf(InvalidScheduleError);
    });
  });

  describe('teto de saldo do prestador (50 000 000,00 Kz)', () => {
    const book = (clientId: string, serviceId: string) =>
      ctx.placeBookingUseCase.execute(clientId, {
        serviceId,
        scheduledAt: inHours(24),
      });

    it('aceita quando o prestador fica exatamente no teto', async () => {
      const client = await ctx.newClient(50_000);
      const provider = await ctx.newProvider();
      const service = await ctx.newService(provider.id, 10_000);
      await ctx.users.setBalance(provider.id, MAX_BALANCE_CENTS - 10_000);

      await book(client.id, service.id);

      expect(await ctx.users.balanceOf(provider.id)).toBe(MAX_BALANCE_CENTS);
      expect(await ctx.users.balanceOf(client.id)).toBe(40_000);
    });

    it('com 1 cêntimo a mais, recusa e não debita o cliente nem cria a reserva', async () => {
      const client = await ctx.newClient(50_000);
      const provider = await ctx.newProvider();
      const service = await ctx.newService(provider.id, 10_000);
      await ctx.users.setBalance(provider.id, MAX_BALANCE_CENTS - 9_999);

      await expect(book(client.id, service.id)).rejects.toBeInstanceOf(
        ProviderBalanceLimitError,
      );

      expect(await ctx.users.balanceOf(client.id)).toBe(50_000);
      expect(await ctx.users.balanceOf(provider.id)).toBe(
        MAX_BALANCE_CENTS - 9_999,
      );
      expect((await ctx.bookings.list({ page: 1, pageSize: 10 })).total).toBe(
        0,
      );
    });

    it('um prestador no teto continua a poder devolver (cancelar) e voltar a receber', async () => {
      const client = await ctx.newClient(50_000);
      const provider = await ctx.newProvider();
      const service = await ctx.newService(provider.id, 10_000);
      await ctx.users.setBalance(provider.id, MAX_BALANCE_CENTS - 10_000);
      const { booking } = await book(client.id, service.id);

      await ctx.cancelBooking.execute(client.id, booking.id);
      expect(await ctx.users.balanceOf(provider.id)).toBe(
        MAX_BALANCE_CENTS - 10_000,
      );

      await expect(book(client.id, service.id)).resolves.toMatchObject({
        replayed: false,
      });
    });

    it('o teto não depende do saldo do cliente', async () => {
      const rich = await ctx.newClient(MAX_BALANCE_CENTS);
      const provider = await ctx.newProvider();
      const service = await ctx.newService(provider.id, 10_000);
      await ctx.users.setBalance(provider.id, MAX_BALANCE_CENTS);
      await expect(book(rich.id, service.id)).rejects.toBeInstanceOf(
        ProviderBalanceLimitError,
      );
    });
  });
});
