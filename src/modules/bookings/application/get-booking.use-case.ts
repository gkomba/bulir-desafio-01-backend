import { Injectable } from '@nestjs/common';
import { Role } from '../../users/domain/role.enum.js';
import type { BookingEntity } from '../domain/booking.entity.js';
import { BookingRepository } from '../domain/booking.repository.js';
import { BookingNotFoundError } from '../domain/bookings.errors.js';

export interface Actor {
  id: string;
  role: Role;
}

@Injectable()
export class GetBooking {
  constructor(private readonly bookings: BookingRepository) {}

  /** O cliente vê as suas reservas; o prestador vê as dos seus serviços. */
  async execute(actor: Actor, bookingId: string): Promise<BookingEntity> {
    const booking = await this.bookings.findById(bookingId);
    const participant =
      booking &&
      (actor.role === Role.CLIENT
        ? booking.clientId === actor.id
        : booking.providerId === actor.id);
    if (!booking || !participant) throw new BookingNotFoundError();
    return booking;
  }
}
