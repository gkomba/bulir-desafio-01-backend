import {
  BookableServiceNotFoundError,
  InsufficientBalanceError,
  InvalidScheduleError,
} from '../domain/bookings.errors.js';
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
});
