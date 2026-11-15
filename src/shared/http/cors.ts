import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface.js';

/**
 * Converte uma lista de origens separadas por vírgulas (por exemplo, em `CORS_ORIGINS`)
 * em origens exatas (`esquema://anfitrião:porta`, sem barra final nem caminho).
 *
 * Nunca aceita `*`: os cookies de sessão exigem origens explícitas.
 */
export function parseCorsOrigins(
  raw: string | undefined,
  /** A variável de onde vêm as origens, para os erros apontarem para o sítio certo. */
  variable = 'CORS_ORIGINS',
): string[] {
  const origins = (raw ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value !== '')
    .map((value) => {
      if (value === '*') {
        throw new Error(
          `${variable} não pode ser "*": com cookies de sessão as origens têm de ser explícitas`,
        );
      }
      return toOrigin(value, variable);
    });
  return [...new Set(origins)];
}

function toOrigin(value: string, variable: string): string {
  const invalid = new Error(`${variable} tem um endereço inválido: "${value}"`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw invalid;
  }
  // `new URL('localhost:5173')` não falha: lê "localhost:" como esquema e a origem fica "null",
  // que páginas isoladas (iframes, ficheiros locais) também enviam. Só se aceita http e https.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw invalid;
  return url.origin;
}

/** Os cabeçalhos que os clientes web enviam e o que o navegador pode ler. */
export const corsOptions = (origins: string[]): CorsOptions => ({
  origin: origins,
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Client-Type',
    'Idempotency-Key',
  ],
  exposedHeaders: ['Idempotent-Replayed'],
  // O navegador guarda a pré-verificação durante 10 minutos.
  maxAge: 600,
});
