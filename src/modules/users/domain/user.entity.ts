import type { Role } from './role.enum.js';

export interface UserEntity {
  id: string;
  fullName: string;
  /** Só os prestadores têm NIF. */
  nif: string | null;
  email: string;
  passwordHash: string;
  role: Role;
  /** Saldo em cêntimos. Nunca negativo. */
  balanceCents: number;
}

export type NewUser = Omit<UserEntity, 'id' | 'balanceCents'>;
