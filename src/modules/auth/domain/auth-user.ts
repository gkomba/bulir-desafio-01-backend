import type { Role } from '../../users/domain/role.enum.js';

export interface AuthUser {
  id: string;
  role: Role;
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}
