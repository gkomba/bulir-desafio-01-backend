import {
  BookingNotActiveError,
  BookingNotFoundError,
  InvalidScheduleError,
} from '../domain/bookings.errors.js';
import {
  type BookingsContext,
  createBookingsContext,
  inHours,
} from '../testing/bookings-test-context.js';

describe('RescheduleBooking', () => {
  let ctx: BookingsContext;
  let client: Awaited<ReturnType<BookingsContext['newClient']>>;
  let provider: Awaited<ReturnType<BookingsContext['newProvider']>>;
  let bookingId: string;

  beforeEach(async () => {
    ctx = createBookingsContext();
    client = await ctx.newClient(50_000);
    provider = await ctx.newProvider();
    const service = await ctx.newService(provider.id, 10_000);
    ({ id: bookingId } = await ctx.placeBooking.execute(client.id, {
      serviceId: service.id,
      scheduledAt: inHours(24),
    }));
  });

  it('o cliente dono altera a data e o dinheiro fica igual', async () => {
    const next = inHours(72);
    const booking = await ctx.rescheduleBooking.execute(
      client.id,
      bookingId,
      next,
    );
    expect(booking.scheduledAt).toEqual(next);
    expect(booking.status).toBe('CONFIRMED');
    expect(await ctx.users.balanceOf(client.id)).toBe(40_000);
  });

  it('rejeita data no passado e mantém a data anterior', async () => {
    const before = (
      await ctx.getBooking.execute({ id: client.id, role: 'CLIENT' }, bookingId)
    ).scheduledAt;
    await expect(
      ctx.rescheduleBooking.execute(client.id, bookingId, inHours(-1)),
    ).rejects.toBeInstanceOf(InvalidScheduleError);
    const after = (
      await ctx.getBooking.execute({ id: client.id, role: 'CLIENT' }, bookingId)
    ).scheduledAt;
    expect(after).toEqual(before);
  });

  it('outro cliente e o prestador não podem reagendar', async () => {
    const stranger = await ctx.newClient();
    for (const userId of [stranger.id, provider.id]) {
      await expect(
        ctx.rescheduleBooking.execute(userId, bookingId, inHours(48)),
      ).rejects.toBeInstanceOf(BookingNotFoundError);
    }
  });

  it('não reagenda reservas canceladas nem concluídas', async () => {
    await ctx.completeBooking.execute(provider.id, bookingId);
    await expect(
      ctx.rescheduleBooking.execute(client.id, bookingId, inHours(48)),
    ).rejects.toBeInstanceOf(BookingNotActiveError);

    const service = await ctx.newService(provider.id, 1_000);
    const { id: other } = await ctx.placeBooking.execute(client.id, {
      serviceId: service.id,
      scheduledAt: inHours(2),
    });
    await ctx.cancelBooking.execute(client.id, other);
    await expect(
      ctx.rescheduleBooking.execute(client.id, other, inHours(48)),
    ).rejects.toBeInstanceOf(BookingNotActiveError);
  });
});
