import {
  BookingNotActiveError,
  BookingNotFoundError,
} from '../domain/bookings.errors.js';
import { MAX_BALANCE_CENTS } from '../../users/domain/user.repository.js';
import {
  type BookingsContext,
  createBookingsContext,
  inHours,
} from '../testing/bookings-test-context.js';

describe('CancelBooking', () => {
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

  it('devolve o valor ao cliente, retira-o ao prestador e cancela', async () => {
    const booking = await ctx.cancelBooking.execute(client.id, bookingId);
    expect(booking.status).toBe('CANCELLED');
    expect(booking.cancelledAt).toBeInstanceOf(Date);
    expect(await ctx.users.balanceOf(client.id)).toBe(50_000);
    expect(await ctx.users.balanceOf(provider.id)).toBe(0);
  });

  it('o reembolso não é limitado pelo teto: o cliente nunca perde dinheiro', async () => {
    await ctx.users.setBalance(client.id, MAX_BALANCE_CENTS);

    await ctx.cancelBooking.execute(client.id, bookingId);

    expect(await ctx.users.balanceOf(client.id)).toBe(
      MAX_BALANCE_CENTS + 10_000,
    );
    expect(await ctx.users.balanceOf(provider.id)).toBe(0);
  });

  it('cancelar duas vezes não devolve o dinheiro duas vezes', async () => {
    await ctx.cancelBooking.execute(client.id, bookingId);
    await expect(
      ctx.cancelBooking.execute(client.id, bookingId),
    ).rejects.toBeInstanceOf(BookingNotActiveError);
    expect(await ctx.users.balanceOf(client.id)).toBe(50_000);
    expect(await ctx.users.balanceOf(provider.id)).toBe(0);
  });

  it('outro cliente não pode cancelar (e não descobre que existe)', async () => {
    const stranger = await ctx.newClient();
    await expect(
      ctx.cancelBooking.execute(stranger.id, bookingId),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
    expect(await ctx.users.balanceOf(client.id)).toBe(40_000);
  });

  it('o prestador não cancela pelo caso de uso do cliente', async () => {
    await expect(
      ctx.cancelBooking.execute(provider.id, bookingId),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
  });

  it('não cancela uma reserva já concluída', async () => {
    await ctx.completeBooking.execute(provider.id, bookingId);
    await expect(
      ctx.cancelBooking.execute(client.id, bookingId),
    ).rejects.toBeInstanceOf(BookingNotActiveError);
    expect(await ctx.users.balanceOf(provider.id)).toBe(10_000);
  });

  it('falha para uma reserva inexistente', async () => {
    await expect(
      ctx.cancelBooking.execute(client.id, 'nao-existe'),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
  });
});
