/**
 * Quantos proxies de confiança há entre a internet e a API (`TRUST_PROXY`). Atrás de um
 * proxy (Render, Railway, nginx), sem isto todos os pedidos parecem vir do IP do proxy:
 * o limite de pedidos seria partilhado por todos os utilizadores. Com isto, usa-se o IP
 * real, lido de `X-Forwarded-For`. Sem a variável, não se confia em nenhum cabeçalho,
 * porque qualquer cliente os pode forjar para fugir ao limite.
 */
export function parseTrustProxy(raw: string | undefined): number | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 1 || hops > 5) {
    throw new Error(
      `TRUST_PROXY tem de ser um número de proxies entre 1 e 5, e recebeu "${value}"`,
    );
  }
  return hops;
}
