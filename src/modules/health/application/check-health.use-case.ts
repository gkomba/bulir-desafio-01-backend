import { Injectable } from '@nestjs/common';
import { DatabasePing } from '../domain/database-ping.js';

export interface HealthReport {
  status: 'ok' | 'error';
  checks: { database: 'up' | 'down' };
}

/** Tempo máximo à espera da base de dados antes de a dar como em baixo. */
export const DATABASE_TIMEOUT_MS = 2_000;

@Injectable()
export class CheckHealth {
  constructor(private readonly database: DatabasePing) {}

  async execute(): Promise<HealthReport> {
    const database = await this.databaseIsUp();
    return {
      status: database ? 'ok' : 'error',
      checks: { database: database ? 'up' : 'down' },
    };
  }

  private async databaseIsUp(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('timeout')),
        DATABASE_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([this.database.ping(), timeout]);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
