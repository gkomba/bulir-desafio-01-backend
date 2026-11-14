import { Injectable } from '@nestjs/common';
import type { BookingEntity } from '../domain/booking.entity.js';
import { BookingRepository } from '../domain/booking.repository.js';
import {
  BookingNotActiveError,
  BookingNotFoundError,
} from '../domain/bookings.errors.js';

@Injectable()
export class CancelBooking {
  constructor(private readonly bookings: BookingRepository) {}

  /** Só o cliente dono da reserva a pode cancelar. */
  async execute(clientId: string, bookingId: string): Promise<BookingEntity> {
    const booking = await this.bookings.findById(bookingId);
    // 404 também quando a reserva é de outro cliente, para não revelar que existe.
    if (!booking || booking.clientId !== clientId) {
      throw new BookingNotFoundError();
    }
    const result = await this.bookings.cancel(bookingId, new Date());
    if (result.status === 'not_active') throw new BookingNotActiveError();
    return result.booking;
  }
}
