import type { NewUser, UserEntity } from './user.entity.js';

/** Limite do saldo: deixa folga num inteiro de 32 bits para devoluções e pagamentos. */
export const MAX_BALANCE_CENTS = 1_000_000_000;

export abstract class UserRepository {
  abstract findById(id: string): Promise<UserEntity | null>;
  abstract findByEmail(email: string): Promise<UserEntity | null>;
  /** Sem NIF (clientes), só compara o e-mail. */
  abstract existsByEmailOrNif(
    email: string,
    nif: string | null,
  ): Promise<boolean>;
  abstract create(data: NewUser): Promise<UserEntity>;
}
