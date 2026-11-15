import type { BookingEntity } from '../domain/booking.entity.js';

/**
 * O que a API devolve de uma reserva: sem a chave de idempotência e com os
 * nomes das duas partes (só os participantes de uma reserva a veem).
 */
export type BookingResponse = Omit<BookingEntity, 'idempotencyKey'> & {
  clientName: string;
  providerName: string;
};

export function toBookingResponse(
  { idempotencyKey: _omit, ...rest }: BookingEntity,
  names: ReadonlyMap<string, string>,
): BookingResponse {
  return {
    ...rest,
    clientName: names.get(rest.clientId) ?? '',
    providerName: names.get(rest.providerId) ?? '',
  };
}
