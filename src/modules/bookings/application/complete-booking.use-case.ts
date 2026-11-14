import { Injectable } from '@nestjs/common';
import type { BookingEntity } from '../domain/booking.entity.js';
import { BookingRepository } from '../domain/booking.repository.js';
import {
  BookingNotActiveError,
  BookingNotFoundError,
} from '../domain/bookings.errors.js';

@Injectable()
export class CompleteBooking {
  constructor(private readonly bookings: BookingRepository) {}

  /** Só o prestador do serviço reservado a pode concluir. */
  async execute(providerId: string, bookingId: string): Promise<BookingEntity> {
    const booking = await this.bookings.findById(bookingId);
    if (!booking || booking.providerId !== providerId) {
      throw new BookingNotFoundError();
    }
    const result = await this.bookings.complete(bookingId, new Date());
    if (result.status === 'not_active') throw new BookingNotActiveError();
    return result.booking;
  }
}
