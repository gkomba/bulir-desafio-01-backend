import type {
  NewPayment,
  PaymentEntity,
  PaymentStatus,
} from './payment.entity.js';

export interface ListPaymentsQuery {
  userId: string;
  status?: PaymentStatus;
  page: number;
  pageSize: number;
}

export interface PaymentPage {
  items: PaymentEntity[];
  total: number;
  page: number;
  pageSize: number;
}

export type SettleResult =
  | { status: 'settled'; payment: PaymentEntity }
  | { status: 'failed'; payment: PaymentEntity }
  | { status: 'not_pending'; payment: PaymentEntity };

export abstract class PaymentRepository {
  abstract findById(id: string): Promise<PaymentEntity | null>;
  abstract findByIdempotencyKey(
    userId: string,
    key: string,
  ): Promise<PaymentEntity | null>;
  abstract list(query: ListPaymentsQuery): Promise<PaymentPage>;

  /**
   * Cria o pagamento PENDING. Se já existir um com a mesma chave de
   * idempotência (mesmo em pedidos simultâneos), devolve esse com
   * `created: false`.
   */
  abstract create(
    data: NewPayment,
  ): Promise<{ payment: PaymentEntity; created: boolean }>;

  /**
   * Marca como SUCCEEDED e credita o saldo, tudo ou nada. Se o crédito
   * ultrapassasse o saldo máximo, o pagamento fica FAILED e o saldo não muda.
   * Só atua sobre pagamentos PENDING, por isso nunca credita duas vezes.
   */
  abstract settle(
    id: string,
    gatewayReference: string,
    now: Date,
  ): Promise<SettleResult>;

  /** Marca como FAILED (só se ainda estiver PENDING). */
  abstract fail(id: string, reason: string, now: Date): Promise<PaymentEntity>;
}
