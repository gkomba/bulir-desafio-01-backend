import type { NewUser, UserEntity } from './user.entity.js';

/**
 * Teto do saldo de cada utilizador: 50 000 000,00 Kz, em cêntimos. Aplica-se
 * ao que entra por pagamentos e por reservas. Os reembolsos de cancelamento não
 * são limitados, para o cliente nunca perder dinheiro.
 */
export const MAX_BALANCE_CENTS = 5_000_000_000;

export abstract class UserRepository {
  abstract findById(id: string): Promise<UserEntity | null>;
  abstract findByEmail(email: string): Promise<UserEntity | null>;
  abstract findByIds(ids: string[]): Promise<UserEntity[]>;
  /** Só os prestadores têm NIF. */
  abstract findByNif(nif: string): Promise<UserEntity | null>;
  /** Sem NIF (clientes), só compara o e-mail. */
  abstract existsByEmailOrNif(
    email: string,
    nif: string | null,
  ): Promise<boolean>;
  abstract create(data: NewUser): Promise<UserEntity>;
}
