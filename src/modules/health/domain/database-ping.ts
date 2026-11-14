/** Porta para verificar se a base de dados responde. */
export abstract class DatabasePing {
  /** Resolve se a base de dados responde e rejeita se não. */
  abstract ping(): Promise<void>;
}
