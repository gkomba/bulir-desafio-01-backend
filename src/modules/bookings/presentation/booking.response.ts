import type { BookingEntity } from '../domain/booking.entity.js';

/** O que a API devolve de uma reserva (sem a chave de idempotência). */
export type BookingResponse = Omit<BookingEntity, 'idempotencyKey'>;

export function toBookingResponse({
  idempotencyKey: _omit,
  ...rest
}: BookingEntity): BookingResponse {
  return rest;
}
