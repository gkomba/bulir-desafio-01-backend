import type { Role } from './role.enum.js';

export interface UserEntity {
  id: string;
  fullName: string;
  nif: string;
  email: string;
  passwordHash: string;
  role: Role;
  /** Saldo em cêntimos. Nunca negativo. */
  balanceCents: number;
}

export type NewUser = Omit<UserEntity, 'id' | 'balanceCents'>;
