export interface NewPasswordResetToken {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export abstract class PasswordResetRepository {
  abstract create(data: NewPasswordResetToken): Promise<void>;

  /**
   * Consome o token e atualiza a senha numa única transação.
   * Devolve o id do utilizador, ou null se o token não existir, tiver
   * expirado ou já tiver sido usado.
   */
  abstract consume(
    tokenHash: string,
    newPasswordHash: string,
    now: Date,
  ): Promise<string | null>;
}
