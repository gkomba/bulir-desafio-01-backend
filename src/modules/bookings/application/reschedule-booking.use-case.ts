import { Injectable } from '@nestjs/common';
import type { BookingEntity } from '../domain/booking.entity.js';
import { BookingRepository } from '../domain/booking.repository.js';
import {
  BookingNotActiveError,
  BookingNotFoundError,
  InvalidScheduleError,
} from '../domain/bookings.errors.js';

@Injectable()
export class RescheduleBooking {
  constructor(private readonly bookings: BookingRepository) {}

  /** Só o cliente dono da reserva a pode reagendar, enquanto estiver ativa. */
  async execute(
    clientId: string,
    bookingId: string,
    scheduledAt: Date,
  ): Promise<BookingEntity> {
    const booking = await this.bookings.findById(bookingId);
    if (!booking || booking.clientId !== clientId) {
      throw new BookingNotFoundError();
    }
    if (scheduledAt.getTime() <= Date.now()) throw new InvalidScheduleError();

    const result = await this.bookings.reschedule(bookingId, scheduledAt);
    if (result.status === 'not_active') throw new BookingNotActiveError();
    return result.booking;
  }
}
