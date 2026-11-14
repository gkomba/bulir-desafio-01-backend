import type { PaymentEntity } from '../domain/payment.entity.js';

/** O que a API devolve de um pagamento (sem a chave de idempotência). */
export type PaymentResponse = Omit<PaymentEntity, 'idempotencyKey'>;

export function toPaymentResponse({
  idempotencyKey: _omit,
  ...rest
}: PaymentEntity): PaymentResponse {
  return rest;
}
