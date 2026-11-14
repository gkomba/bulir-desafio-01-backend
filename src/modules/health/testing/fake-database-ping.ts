import { DatabasePing } from '../domain/database-ping.js';

export class FakeDatabasePing extends DatabasePing {
  healthy = true;

  async ping(): Promise<void> {
    if (!this.healthy) throw new Error('base de dados em baixo');
  }
}
