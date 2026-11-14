import { Injectable } from '@nestjs/common';
import { Role } from '../../users/domain/role.enum.js';
import type { BookingStatus } from '../domain/booking.entity.js';
import {
  type BookingPage,
  BookingRepository,
} from '../domain/booking.repository.js';
import type { Actor } from './get-booking.use-case.js';

export interface ListBookingsInput {
  status?: BookingStatus;
  page: number;
  pageSize: number;
}

@Injectable()
export class ListBookings {
  constructor(private readonly bookings: BookingRepository) {}

  /** Histórico: o cliente vê as suas reservas; o prestador, as dos seus serviços. */
  execute(actor: Actor, input: ListBookingsInput): Promise<BookingPage> {
    return this.bookings.list({
      ...input,
      ...(actor.role === Role.CLIENT
        ? { clientId: actor.id }
        : { providerId: actor.id }),
    });
  }
}
