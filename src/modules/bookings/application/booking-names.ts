import { Injectable } from '@nestjs/common';
import { UserRepository } from '../../users/domain/user.repository.js';
import type { BookingEntity } from '../domain/booking.entity.js';

/** Nomes do cliente e do prestador de cada reserva, para o histórico os mostrar. */
@Injectable()
export class BookingNames {
  constructor(private readonly users: UserRepository) {}

  /** Uma só consulta para todas as reservas: id do utilizador para o nome. */
  async of(bookings: BookingEntity[]): Promise<Map<string, string>> {
    const ids = [
      ...new Set(bookings.flatMap((b) => [b.clientId, b.providerId])),
    ];
    if (ids.length === 0) return new Map();
    const users = await this.users.findByIds(ids);
    return new Map(users.map((u) => [u.id, u.fullName]));
  }
}
