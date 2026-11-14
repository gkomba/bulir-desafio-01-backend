import type { AuthUser } from './auth-user.js';

export abstract class AccessTokenService {
  abstract sign(user: AuthUser): Promise<string>;

  /** Devolve o utilizador do token, ou null se for inválido ou tiver expirado. */
  abstract verify(token: string): Promise<AuthUser | null>;
}
