import {
  BookingNotActiveError,
  BookingNotFoundError,
} from '../domain/bookings.errors.js';
import {
  type BookingsContext,
  createBookingsContext,
  inHours,
} from '../testing/bookings-test-context.js';

describe('CompleteBooking', () => {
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

  it('o prestador conclui a reserva sem mexer nos saldos', async () => {
    const booking = await ctx.completeBooking.execute(provider.id, bookingId);
    expect(booking.status).toBe('COMPLETED');
    expect(booking.completedAt).toBeInstanceOf(Date);
    expect(await ctx.users.balanceOf(client.id)).toBe(40_000);
    expect(await ctx.users.balanceOf(provider.id)).toBe(10_000);
  });

  it('outro prestador não pode concluir', async () => {
    const other = await ctx.newProvider();
    await expect(
      ctx.completeBooking.execute(other.id, bookingId),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
  });

  it('o cliente não conclui pelo caso de uso do prestador', async () => {
    await expect(
      ctx.completeBooking.execute(client.id, bookingId),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
  });

  it('não conclui duas vezes nem uma reserva cancelada', async () => {
    await ctx.completeBooking.execute(provider.id, bookingId);
    await expect(
      ctx.completeBooking.execute(provider.id, bookingId),
    ).rejects.toBeInstanceOf(BookingNotActiveError);

    const service = await ctx.newService(provider.id, 1_000);
    const { id: other } = await ctx.placeBooking.execute(client.id, {
      serviceId: service.id,
      scheduledAt: inHours(2),
    });
    await ctx.cancelBooking.execute(client.id, other);
    await expect(
      ctx.completeBooking.execute(provider.id, other),
    ).rejects.toBeInstanceOf(BookingNotActiveError);
  });
});
