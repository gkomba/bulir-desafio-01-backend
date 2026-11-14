import { Injectable } from '@nestjs/common';
import { ServiceRepository } from '../../services/domain/service.repository.js';
import type { BookingEntity } from '../domain/booking.entity.js';
import { BookingRepository } from '../domain/booking.repository.js';
import {
  BookableServiceNotFoundError,
  InsufficientBalanceError,
  InvalidScheduleError,
} from '../domain/bookings.errors.js';

export interface PlaceBookingInput {
  serviceId: string;
  scheduledAt: Date;
}

@Injectable()
export class PlaceBooking {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly services: ServiceRepository,
  ) {}

  async execute(
    clientId: string,
    input: PlaceBookingInput,
  ): Promise<BookingEntity> {
    if (input.scheduledAt.getTime() <= Date.now()) {
      throw new InvalidScheduleError();
    }
    const service = await this.services.findById(input.serviceId);
    if (!service) throw new BookableServiceNotFoundError();

    const result = await this.bookings.place({
      clientId,
      providerId: service.providerId,
      serviceId: service.id,
      serviceName: service.name,
      priceCents: service.priceCents,
      scheduledAt: input.scheduledAt,
    });
    if (result.status === 'insufficient_balance') {
      throw new InsufficientBalanceError();
    }
    return result.booking;
  }
}
