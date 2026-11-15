const MIN_LENGTH = 32;
const PLACEHOLDERS = ['change-me', 'changeme', 'secret', 'segredo'];

/**
 * Em produção, recusa um segredo que se adivinha ou que veio do `.env.example`: quem o
 * conhecer forja access tokens de qualquer utilizador. Fora de produção aceita tudo,
 * para os testes e o desenvolvimento local.
 */
export function assertStrongJwtSecret(
  secret: string,
  nodeEnv: string | undefined,
): string {
  if (nodeEnv?.trim().toLowerCase() !== 'production') return secret;
  const weak =
    secret.length < MIN_LENGTH ||
    PLACEHOLDERS.some((value) => secret.toLowerCase().startsWith(value));
  if (weak) {
    throw new Error(
      `JWT_SECRET é fraco: em produção tem de ter pelo menos ${MIN_LENGTH} caracteres e não pode ser o valor de exemplo. Gere um com: openssl rand -hex 32`,
    );
  }
  return secret;
}
