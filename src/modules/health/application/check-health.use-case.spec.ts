import { DatabasePing } from '../domain/database-ping.js';
import { FakeDatabasePing } from '../testing/fake-database-ping.js';
import { CheckHealth, DATABASE_TIMEOUT_MS } from './check-health.use-case.js';

class HangingPing extends DatabasePing {
  ping(): Promise<void> {
    return new Promise(() => {});
  }
}

describe('CheckHealth', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ok quando a base de dados responde', async () => {
    expect(await new CheckHealth(new FakeDatabasePing()).execute()).toEqual({
      status: 'ok',
      checks: { database: 'up' },
    });
  });

  it('error quando a base de dados falha', async () => {
    const database = new FakeDatabasePing();
    database.healthy = false;
    expect(await new CheckHealth(database).execute()).toEqual({
      status: 'error',
      checks: { database: 'down' },
    });
  });

  it('error quando a base de dados não responde a tempo', async () => {
    vi.useFakeTimers();
    const pending = new CheckHealth(new HangingPing()).execute();
    await vi.advanceTimersByTimeAsync(DATABASE_TIMEOUT_MS);
    expect(await pending).toEqual({
      status: 'error',
      checks: { database: 'down' },
    });
  });

  it('não deixa temporizadores pendentes quando responde', async () => {
    vi.useFakeTimers();
    await new CheckHealth(new FakeDatabasePing()).execute();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('não expõe detalhes do erro', async () => {
    const database = new FakeDatabasePing();
    database.healthy = false;
    const report = await new CheckHealth(database).execute();
    expect(JSON.stringify(report)).not.toContain('baixo');
  });
});
