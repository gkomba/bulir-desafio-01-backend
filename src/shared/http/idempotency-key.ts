import { BadRequestException } from '@nestjs/common';

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{1,64}$/;

/** Valida o cabeçalho `Idempotency-Key` (opcional). Devolve a chave, ou undefined se não veio. */
export function parseIdempotencyKey(
  value: string | undefined,
): string | undefined {
  if (value === undefined) return undefined;
  if (!IDEMPOTENCY_KEY.test(value)) {
    throw new BadRequestException(
      'Idempotency-Key deve ter 1 a 64 caracteres: letras, números, "_" ou "-"',
    );
  }
  return value;
}
