import { Injectable } from '@nestjs/common';
import { ServiceRepository } from '../../services/domain/service.repository.js';
import type { BookingEntity } from '../domain/booking.entity.js';
import { BookingRepository } from '../domain/booking.repository.js';
import {
  BookableServiceNotFoundError,
  IdempotencyKeyReusedError,
  InsufficientBalanceError,
  InvalidScheduleError,
  ProviderBalanceLimitError,
} from '../domain/bookings.errors.js';

export interface PlaceBookingInput {
  serviceId: string;
  scheduledAt: Date;
  idempotencyKey?: string;
}

export interface PlaceBookingResult {
  booking: BookingEntity;
  /** true quando a Idempotency-Key já tinha criado esta reserva e devolvemos a anterior. */
  replayed: boolean;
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
  ): Promise<PlaceBookingResult> {
    const key = input.idempotencyKey ?? null;

    // Primeiro a chave: repetir um pedido antigo devolve o resultado de então,
    // mesmo que a data já tenha passado ou o saldo já não chegue.
    if (key) {
      const existing = await this.bookings.findByIdempotencyKey(clientId, key);
      if (existing) return this.replay(existing, input);
    }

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
      idempotencyKey: key,
    });
    switch (result.status) {
      case 'insufficient_balance':
        throw new InsufficientBalanceError();
      case 'provider_balance_limit':
        throw new ProviderBalanceLimitError();
      case 'replayed':
        // Pedido simultâneo com a mesma chave: o outro é que criou a reserva.
        return this.replay(result.booking, input);
      default:
        return { booking: result.booking, replayed: false };
    }
  }

  private replay(
    existing: BookingEntity,
    input: PlaceBookingInput,
  ): PlaceBookingResult {
    if (
      existing.serviceId !== input.serviceId ||
      existing.scheduledAt.getTime() !== input.scheduledAt.getTime()
    ) {
      throw new IdempotencyKeyReusedError();
    }
    return { booking: existing, replayed: true };
  }
}
