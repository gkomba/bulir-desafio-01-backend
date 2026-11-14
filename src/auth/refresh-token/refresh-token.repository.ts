export interface NewRefreshToken {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export type RotationResult =
  | { status: 'rotated'; userId: string }
  | { status: 'reused' }
  | { status: 'invalid' };

export abstract class RefreshTokenRepository {
  abstract create(data: NewRefreshToken): Promise<void>;

  /**
   * Revoga o token atual e cria o novo numa única transação.
   * Se o token já estava revogado (reutilização), revoga todos os tokens
   * do utilizador e devolve 'reused'.
   */
  abstract rotate(
    currentHash: string,
    next: Omit<NewRefreshToken, 'userId'>,
    now: Date,
  ): Promise<RotationResult>;

  abstract revoke(tokenHash: string, now: Date): Promise<void>;
  abstract revokeAllForUser(userId: string, now: Date): Promise<void>;
}
