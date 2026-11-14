export abstract class PasswordHasher {
  abstract hash(plain: string): Promise<string>;

  /**
   * Com `hash` nulo (utilizador inexistente) faz na mesma uma comparação
   * completa e devolve false, para igualar o tempo de resposta.
   */
  abstract compare(plain: string, hash: string | null): Promise<boolean>;
}
