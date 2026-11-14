export abstract class OpaqueTokenService {
  /** Gera um token aleatório, para enviar ao cliente. */
  abstract generate(): string;

  /** Hash determinístico, para guardar e procurar o token na base de dados. */
  abstract hash(token: string): string;
}
