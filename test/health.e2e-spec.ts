import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { FakeDatabasePing } from '../src/modules/health/testing/fake-database-ping.js';
import { createTestApp } from './support/create-test-app.js';

describe('Health check (e2e)', () => {
  let app: INestApplication<App>;
  let database: FakeDatabasePing;

  beforeEach(async () => {
    ({ app, database } = await createTestApp());
  });

  afterEach(async () => {
    await app.close();
  });

  it('200 sem autenticação quando a base de dados responde', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', checks: { database: 'up' } });
  });

  it('503 quando a base de dados está em baixo', async () => {
    database.healthy = false;
    const res = await request(app.getHttpServer()).get('/health').expect(503);
    expect(res.body).toEqual({ status: 'error', checks: { database: 'down' } });
  });

  it('volta a 200 quando a base de dados recupera', async () => {
    database.healthy = false;
    await request(app.getHttpServer()).get('/health').expect(503);
    database.healthy = true;
    await request(app.getHttpServer()).get('/health').expect(200);
  });

  it('não tem o prefixo de versão', async () => {
    await request(app.getHttpServer()).get('/v1/health').expect(404);
  });

  it('não tem limite de pedidos (os healthchecks são frequentes)', async () => {
    for (let i = 0; i < 120; i++) {
      await request(app.getHttpServer()).get('/health').expect(200);
    }
  });

  it('não conta para o limite de pedidos das outras rotas', async () => {
    for (let i = 0; i < 100; i++) {
      await request(app.getHttpServer()).get('/health').expect(200);
    }
    await request(app.getHttpServer()).get('/v1/auth/me').expect(401);
  });
});
