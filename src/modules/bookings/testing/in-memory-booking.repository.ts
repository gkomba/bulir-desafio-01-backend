import { randomUUID } from 'node:crypto';
import { MAX_BALANCE_CENTS } from '../../users/domain/user.repository.js';
import type { InMemoryUserRepository } from '../../users/testing/in-memory-user.repository.js';
import type { BookingEntity, NewBooking } from '../domain/booking.entity.js';
import {
  type BookingPage,
  BookingRepository,
  type ListBookingsQuery,
  type PlaceResult,
  type TransitionResult,
} from '../domain/booking.repository.js';

export class InMemoryBookingRepository extends BookingRepository {
  private readonly items: BookingEntity[] = [];

  constructor(private readonly users: InMemoryUserRepository) {
    super();
  }

  async findById(id: string): Promise<BookingEntity | null> {
    return this.items.find((b) => b.id === id) ?? null;
  }

  async findByIdempotencyKey(
    clientId: string,
    key: string,
  ): Promise<BookingEntity | null> {
    return (
      this.items.find(
        (b) => b.clientId === clientId && b.idempotencyKey === key,
      ) ?? null
    );
  }

  async list({
    clientId,
    providerId,
    status,
    page,
    pageSize,
  }: ListBookingsQuery): Promise<BookingPage> {
    // Mais recentes primeiro: ordem de inserção invertida.
    const all = [...this.items]
      .reverse()
      .filter(
        (b) =>
          (!clientId || b.clientId === clientId) &&
          (!providerId || b.providerId === providerId) &&
          (!status || b.status === status),
      );
    const start = (page - 1) * pageSize;
    return {
      items: all.slice(start, start + pageSize),
      total: all.length,
      page,
      pageSize,
    };
  }

  async place(data: NewBooking): Promise<PlaceResult> {
    if (data.idempotencyKey) {
      const existing = await this.findByIdempotencyKey(
        data.clientId,
        data.idempotencyKey,
      );
      if (existing) return { status: 'replayed', booking: existing };
    }
    if ((await this.users.balanceOf(data.clientId)) < data.priceCents) {
      return { status: 'insufficient_balance' };
    }
    if (
      (await this.users.balanceOf(data.providerId)) >
      MAX_BALANCE_CENTS - data.priceCents
    ) {
      return { status: 'provider_balance_limit' };
    }
    await this.users.adjustBalance(data.clientId, -data.priceCents);
    await this.users.adjustBalance(data.providerId, data.priceCents);
    const now = new Date();
    const booking: BookingEntity = {
      id: randomUUID(),
      ...data,
      status: 'CONFIRMED',
      cancelledAt: null,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.items.push(booking);
    return { status: 'placed', booking };
  }

  async cancel(id: string, now: Date): Promise<TransitionResult> {
    const booking = this.items.find((b) => b.id === id);
    if (!booking || booking.status !== 'CONFIRMED') {
      return { status: 'not_active' };
    }
    booking.status = 'CANCELLED';
    booking.cancelledAt = now;
    await this.users.adjustBalance(booking.providerId, -booking.priceCents);
    await this.users.adjustBalance(booking.clientId, booking.priceCents);
    return { status: 'done', booking };
  }

  async complete(id: string, now: Date): Promise<TransitionResult> {
    const booking = this.items.find((b) => b.id === id);
    if (!booking || booking.status !== 'CONFIRMED') {
      return { status: 'not_active' };
    }
    booking.status = 'COMPLETED';
    booking.completedAt = now;
    return { status: 'done', booking };
  }

  async reschedule(id: string, scheduledAt: Date): Promise<TransitionResult> {
    const booking = this.items.find((b) => b.id === id);
    if (!booking || booking.status !== 'CONFIRMED') {
      return { status: 'not_active' };
    }
    booking.scheduledAt = scheduledAt;
    return { status: 'done', booking };
  }
}
