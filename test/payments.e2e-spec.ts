import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { MAX_BALANCE_CENTS } from '../src/modules/users/domain/user.repository.js';
import type { InMemoryUserRepository } from '../src/modules/users/testing/in-memory-user.repository.js';
import { createTestApp, signUp } from './support/create-test-app.js';

const pay = { amountCents: 10_000, method: 'CARD' };

describe('Simulador de pagamentos (e2e)', () => {
  let app: INestApplication<App>;
  let users: InMemoryUserRepository;

  beforeEach(async () => {
    ({ app, users } = await createTestApp());
  });

  afterEach(async () => {
    await app.close();
  });

  const balanceOf = async (u: { http: ReturnType<typeof request.agent> }) =>
    (await u.http.get('/v1/auth/me').expect(200)).body.balanceCents as number;

  it('exige autenticação', async () => {
    const http = request(app.getHttpServer());
    await http.post('/v1/payments').send(pay).expect(401);
    await http.get('/v1/payments').expect(401);
  });

  it('só clientes pagam e consultam pagamentos', async () => {
    const provider = await signUp(app, 'PROVIDER');
    await provider.http.post('/v1/payments').send(pay).expect(403);
    await provider.http.get('/v1/payments').expect(403);
  });

  describe('criar', () => {
    it('aprovado: 201, credita o saldo e devolve a referência do simulador', async () => {
      const client = await signUp(app, 'CLIENT');
      const res = await client.http.post('/v1/payments').send(pay).expect(201);

      expect(res.body).toMatchObject({
        userId: client.id,
        amountCents: 10_000,
        method: 'CARD',
        status: 'SUCCEEDED',
        failureReason: null,
      });
      expect(res.body.gatewayReference).toMatch(/^SIM-[0-9A-F]{8}$/);
      expect(res.body).not.toHaveProperty('idempotencyKey');
      expect(await balanceOf(client)).toBe(10_000);
    });

    it.each(['CARD', 'MULTICAXA_EXPRESS', 'BANK_REFERENCE'])(
      'aceita o método %s',
      async (method) => {
        const client = await signUp(app, 'CLIENT');
        await client.http
          .post('/v1/payments')
          .send({ amountCents: 500, method })
          .expect(201);
        expect(await balanceOf(client)).toBe(500);
      },
    );

    it('recusado: 402 com o pagamento FAILED e sem mexer no saldo', async () => {
      const client = await signUp(app, 'CLIENT');
      const res = await client.http
        .post('/v1/payments')
        .send({ ...pay, testScenario: 'DECLINED' })
        .expect(402);
      expect(res.body).toMatchObject({
        status: 'FAILED',
        failureReason: 'DECLINED_BY_ISSUER',
      });
      expect(await balanceOf(client)).toBe(0);
    });

    it('erro do gateway: 402 com GATEWAY_UNAVAILABLE e sem mexer no saldo', async () => {
      const client = await signUp(app, 'CLIENT');
      const res = await client.http
        .post('/v1/payments')
        .send({ ...pay, testScenario: 'GATEWAY_ERROR' })
        .expect(402);
      expect(res.body).toMatchObject({
        status: 'FAILED',
        failureReason: 'GATEWAY_UNAVAILABLE',
      });
      expect(await balanceOf(client)).toBe(0);
    });

    it('rejeita dados inválidos e campos desconhecidos', async () => {
      const client = await signUp(app, 'CLIENT');
      const send = (body: object) =>
        client.http.post('/v1/payments').send(body);
      await send({ ...pay, amountCents: 0 }).expect(400);
      await send({ ...pay, amountCents: 10.5 }).expect(400);
      await send({ ...pay, amountCents: 100_000_001 }).expect(400);
      await send({ ...pay, method: 'PAYPAL' }).expect(400);
      await send({ ...pay, testScenario: 'EXPLODE' }).expect(400);
      await send({ ...pay, userId: 'outro' }).expect(400);
      await send({ method: 'CARD' }).expect(400);
      expect(await balanceOf(client)).toBe(0);
    });

    it('limita a 10 pagamentos por minuto', async () => {
      const client = await signUp(app, 'CLIENT');
      for (let i = 0; i < 10; i++) {
        await client.http
          .post('/v1/payments')
          .send({ amountCents: 1, method: 'CARD' })
          .expect(201);
      }
      await client.http
        .post('/v1/payments')
        .send({ amountCents: 1, method: 'CARD' })
        .expect(429);
      expect(await balanceOf(client)).toBe(10);
    });
  });

  describe('Idempotency-Key', () => {
    it('repetir o pedido devolve o mesmo pagamento (200) e só credita uma vez', async () => {
      const client = await signUp(app, 'CLIENT');
      const first = await client.http
        .post('/v1/payments')
        .set('Idempotency-Key', 'pedido-1')
        .send(pay)
        .expect(201);
      const second = await client.http
        .post('/v1/payments')
        .set('Idempotency-Key', 'pedido-1')
        .send(pay)
        .expect(200);

      expect(second.body.id).toBe(first.body.id);
      expect(second.headers['idempotent-replayed']).toBe('true');
      expect(first.headers['idempotent-replayed']).toBeUndefined();
      expect(await balanceOf(client)).toBe(10_000);
      expect((await client.http.get('/v1/payments')).body.total).toBe(1);
    });

    it('repetir um pedido recusado devolve o mesmo 402', async () => {
      const client = await signUp(app, 'CLIENT');
      const send = () =>
        client.http
          .post('/v1/payments')
          .set('Idempotency-Key', 'k')
          .send({ ...pay, testScenario: 'DECLINED' });
      const first = await send().expect(402);
      const second = await send().expect(402);
      expect(second.body.id).toBe(first.body.id);
    });

    it('a mesma chave com outro valor devolve 409 e não credita', async () => {
      const client = await signUp(app, 'CLIENT');
      await client.http
        .post('/v1/payments')
        .set('Idempotency-Key', 'k')
        .send(pay)
        .expect(201);
      await client.http
        .post('/v1/payments')
        .set('Idempotency-Key', 'k')
        .send({ ...pay, amountCents: 99 })
        .expect(409);
      expect(await balanceOf(client)).toBe(10_000);
    });

    it('rejeita chaves com formato inválido', async () => {
      const client = await signUp(app, 'CLIENT');
      for (const key of ['com espaços', 'a'.repeat(65), 'ção']) {
        await client.http
          .post('/v1/payments')
          .set('Idempotency-Key', key)
          .send(pay)
          .expect(400);
      }
      expect(await balanceOf(client)).toBe(0);
    });

    it('a mesma chave de outro cliente é independente', async () => {
      const a = await signUp(app, 'CLIENT');
      const b = await signUp(app, 'CLIENT');
      await a.http
        .post('/v1/payments')
        .set('Idempotency-Key', 'k')
        .send(pay)
        .expect(201);
      await b.http
        .post('/v1/payments')
        .set('Idempotency-Key', 'k')
        .send(pay)
        .expect(201);
      expect(await balanceOf(b)).toBe(10_000);
    });
  });

  describe('histórico', () => {
    it('lista só os pagamentos do cliente, filtra por estado e pagina', async () => {
      const client = await signUp(app, 'CLIENT');
      const other = await signUp(app, 'CLIENT');
      const ids: string[] = [];
      for (const testScenario of ['SUCCESS', 'DECLINED', 'SUCCESS']) {
        const res = await client.http
          .post('/v1/payments')
          .send({ ...pay, testScenario });
        ids.push(res.body.id);
      }
      await other.http.post('/v1/payments').send(pay).expect(201);

      const all = await client.http.get('/v1/payments').expect(200);
      expect(all.body.total).toBe(3);
      expect(all.body.items.map((p: { id: string }) => p.id)).toEqual(
        [...ids].reverse(),
      );
      expect(all.body.items[0]).not.toHaveProperty('idempotencyKey');

      const failed = await client.http
        .get('/v1/payments?status=FAILED')
        .expect(200);
      expect(failed.body.items.map((p: { id: string }) => p.id)).toEqual([
        ids[1],
      ]);

      const page = await client.http
        .get('/v1/payments?page=2&pageSize=2')
        .expect(200);
      expect(page.body).toMatchObject({ total: 3, page: 2 });
      expect(page.body.items).toHaveLength(1);

      await client.http.get('/v1/payments?status=ATIVO').expect(400);
    });

    it('GET por id: o dono vê, os outros recebem 404', async () => {
      const client = await signUp(app, 'CLIENT');
      const stranger = await signUp(app, 'CLIENT');
      const { body } = await client.http
        .post('/v1/payments')
        .send(pay)
        .expect(201);

      await client.http.get(`/v1/payments/${body.id}`).expect(200);
      await stranger.http.get(`/v1/payments/${body.id}`).expect(404);
      await client.http.get('/v1/payments/nao-e-uuid').expect(400);
    });
  });

  it('o saldo pago serve para reservar (fluxo completo)', async () => {
    const provider = await signUp(app, 'PROVIDER');
    const client = await signUp(app, 'CLIENT');
    const { body: service } = await provider.http
      .post('/v1/services')
      .send({
        name: 'Corte de cabelo',
        description: 'Corte',
        priceCents: 7_000,
      })
      .expect(201);
    const book = () =>
      client.http.post('/v1/bookings').send({
        serviceId: service.id,
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
      });

    await book().expect(422);
    await client.http
      .post('/v1/payments')
      .send({ ...pay, testScenario: 'DECLINED' })
      .expect(402);
    await book().expect(422);

    await client.http.post('/v1/payments').send(pay).expect(201);
    await book().expect(201);
    expect(await balanceOf(client)).toBe(3_000);
    expect(await balanceOf(provider)).toBe(7_000);
  });

  describe('teto de saldo (50 000 000,00 Kz)', () => {
    it('chega exatamente ao teto, mas não passa: o seguinte fica FAILED', async () => {
      const client = await signUp(app, 'CLIENT');
      await users.setBalance(client.id, MAX_BALANCE_CENTS - 10_000);

      await client.http.post('/v1/payments').send(pay).expect(201);
      // Acima de 2^31 cêntimos: o saldo continua a ser um número exato na API.
      expect(await balanceOf(client)).toBe(5_000_000_000);

      const res = await client.http
        .post('/v1/payments')
        .send({ amountCents: 1, method: 'CARD' })
        .expect(402);
      expect(res.body).toMatchObject({
        status: 'FAILED',
        failureReason: 'BALANCE_LIMIT_EXCEEDED',
      });
      expect(await balanceOf(client)).toBe(5_000_000_000);
    });

    it('um pagamento que ultrapassa o teto não credita nada', async () => {
      const client = await signUp(app, 'CLIENT');
      await users.setBalance(client.id, MAX_BALANCE_CENTS - 9_999);

      await client.http.post('/v1/payments').send(pay).expect(402);

      expect(await balanceOf(client)).toBe(MAX_BALANCE_CENTS - 9_999);
    });
  });
});
