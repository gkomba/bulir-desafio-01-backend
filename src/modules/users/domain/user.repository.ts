import type { NewUser, UserEntity } from './user.entity.js';

/** Limite do saldo: deixa folga num inteiro de 32 bits para devoluções. */
export const MAX_BALANCE_CENTS = 1_000_000_000;

export abstract class UserRepository {
  abstract findById(id: string): Promise<UserEntity | null>;
  abstract findByEmail(email: string): Promise<UserEntity | null>;
  abstract existsByEmailOrNif(email: string, nif: string): Promise<boolean>;
  abstract create(data: NewUser): Promise<UserEntity>;

  /**
   * Credita o saldo de forma atómica. Devolve o novo saldo, ou null se o
   * resultado ultrapassasse MAX_BALANCE_CENTS.
   */
  abstract deposit(userId: string, amountCents: number): Promise<number | null>;
}
