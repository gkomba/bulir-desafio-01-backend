import type {
  BookingEntity,
  BookingStatus,
  NewBooking,
} from './booking.entity.js';

export interface ListBookingsQuery {
  /** Devolve só reservas deste cliente. */
  clientId?: string;
  /** Devolve só reservas dos serviços deste prestador. */
  providerId?: string;
  status?: BookingStatus;
  page: number;
  pageSize: number;
}

export interface BookingPage {
  items: BookingEntity[];
  total: number;
  page: number;
  pageSize: number;
}

export type PlaceResult =
  | { status: 'placed'; booking: BookingEntity }
  /** A Idempotency-Key já tinha criado esta reserva: nada foi cobrado de novo. */
  | { status: 'replayed'; booking: BookingEntity }
  | { status: 'insufficient_balance' }
  /** Receber o valor levaria o saldo do prestador acima do teto. */
  | { status: 'provider_balance_limit' };

export type TransitionResult =
  { status: 'done'; booking: BookingEntity } | { status: 'not_active' };

/**
 * As operações que mexem em dinheiro são atómicas: ou o saldo do cliente, o
 * saldo do prestador e a reserva mudam todos, ou não muda nada. As transições
 * só se aplicam a reservas ainda CONFIRMED, por isso pedidos simultâneos não
 * podem, por exemplo, devolver o dinheiro duas vezes.
 */
export abstract class BookingRepository {
  abstract findById(id: string): Promise<BookingEntity | null>;
  abstract findByIdempotencyKey(
    clientId: string,
    key: string,
  ): Promise<BookingEntity | null>;
  abstract list(query: ListBookingsQuery): Promise<BookingPage>;

  /**
   * Debita o cliente (se tiver saldo), credita o prestador e cria a reserva.
   * Com a mesma Idempotency-Key (mesmo em pedidos simultâneos) só uma reserva
   * é criada e cobrada: as outras chamadas recebem `replayed`.
   */
  abstract place(data: NewBooking): Promise<PlaceResult>;

  /** Marca como CANCELLED e devolve o valor ao cliente, retirando-o ao prestador. */
  abstract cancel(id: string, now: Date): Promise<TransitionResult>;

  /** Marca como COMPLETED. Não move dinheiro: o pagamento ocorre na reserva. */
  abstract complete(id: string, now: Date): Promise<TransitionResult>;

  abstract reschedule(id: string, scheduledAt: Date): Promise<TransitionResult>;
}
