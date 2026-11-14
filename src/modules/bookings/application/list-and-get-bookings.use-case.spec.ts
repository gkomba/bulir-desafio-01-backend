import { BookingNotFoundError } from '../domain/bookings.errors.js';
import {
  type BookingsContext,
  createBookingsContext,
  inHours,
} from '../testing/bookings-test-context.js';

describe('histórico de reservas', () => {
  let ctx: BookingsContext;
  let ana: Awaited<ReturnType<BookingsContext['newClient']>>;
  let bruno: Awaited<ReturnType<BookingsContext['newClient']>>;
  let p1: Awaited<ReturnType<BookingsContext['newProvider']>>;
  let p2: Awaited<ReturnType<BookingsContext['newProvider']>>;
  let anaBookings: string[];

  const book = async (clientId: string, providerId: string) => {
    const service = await ctx.newService(providerId, 1_000);
    const { id } = await ctx.placeBooking.execute(clientId, {
      serviceId: service.id,
      scheduledAt: inHours(24),
    });
    return id;
  };

  beforeEach(async () => {
    ctx = createBookingsContext();
    ana = await ctx.newClient(100_000);
    bruno = await ctx.newClient(100_000);
    p1 = await ctx.newProvider();
    p2 = await ctx.newProvider();
    anaBookings = [await book(ana.id, p1.id), await book(ana.id, p2.id)];
    anaBookings.push(await book(ana.id, p1.id));
    await book(bruno.id, p1.id);
  });

  it('o cliente só vê as suas reservas, das mais recentes para as mais antigas', async () => {
    const page = await ctx.listBookings.execute(
      { id: ana.id, role: 'CLIENT' },
      { page: 1, pageSize: 20 },
    );
    expect(page.total).toBe(3);
    expect(page.items.map((b) => b.id)).toEqual([...anaBookings].reverse());
  });

  it('o prestador só vê as reservas dos seus serviços', async () => {
    const page = await ctx.listBookings.execute(
      { id: p1.id, role: 'PROVIDER' },
      { page: 1, pageSize: 20 },
    );
    expect(page.total).toBe(3);
    expect(page.items.every((b) => b.providerId === p1.id)).toBe(true);
  });

  it('filtra por estado', async () => {
    await ctx.cancelBooking.execute(ana.id, anaBookings[0]);
    const cancelled = await ctx.listBookings.execute(
      { id: ana.id, role: 'CLIENT' },
      { page: 1, pageSize: 20, status: 'CANCELLED' },
    );
    expect(cancelled.items.map((b) => b.id)).toEqual([anaBookings[0]]);
    const confirmed = await ctx.listBookings.execute(
      { id: ana.id, role: 'CLIENT' },
      { page: 1, pageSize: 20, status: 'CONFIRMED' },
    );
    expect(confirmed.total).toBe(2);
  });

  it('pagina', async () => {
    const page = await ctx.listBookings.execute(
      { id: ana.id, role: 'CLIENT' },
      { page: 2, pageSize: 2 },
    );
    expect(page.items).toHaveLength(1);
    expect(page.total).toBe(3);
  });

  it('o histórico mantém as reservas canceladas', async () => {
    await ctx.cancelBooking.execute(ana.id, anaBookings[0]);
    const page = await ctx.listBookings.execute(
      { id: ana.id, role: 'CLIENT' },
      { page: 1, pageSize: 20 },
    );
    expect(page.total).toBe(3);
  });

  it('get: participantes veem a reserva e os outros recebem 404', async () => {
    const id = anaBookings[0];
    await expect(
      ctx.getBooking.execute({ id: ana.id, role: 'CLIENT' }, id),
    ).resolves.toMatchObject({ id });
    await expect(
      ctx.getBooking.execute({ id: p1.id, role: 'PROVIDER' }, id),
    ).resolves.toMatchObject({ id });

    for (const actor of [
      { id: bruno.id, role: 'CLIENT' as const },
      { id: p2.id, role: 'PROVIDER' as const },
    ]) {
      await expect(ctx.getBooking.execute(actor, id)).rejects.toBeInstanceOf(
        BookingNotFoundError,
      );
    }
  });
});
