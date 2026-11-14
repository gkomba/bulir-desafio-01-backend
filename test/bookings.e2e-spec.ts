import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { createTestApp, signUp } from './support/create-test-app.js';

const inHours = (h: number) =>
  new Date(Date.now() + h * 3_600_000).toISOString();

describe('Reservas (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    ({ app } = await createTestApp());
  });

  afterEach(async () => {
    await app.close();
  });

  /** Cria um prestador com um serviço e um cliente com saldo. */
  async function scenario(priceCents = 10_000, deposit = 50_000) {
    const provider = await signUp(app, 'PROVIDER');
    const client = await signUp(app, 'CLIENT');
    const { body: service } = await provider.http
      .post('/v1/services')
      .send({
        name: 'Corte de cabelo',
        description: 'Corte masculino',
        priceCents,
      })
      .expect(201);
    if (deposit > 0) {
      await client.http
        .post('/v1/users/me/deposit')
        .send({ amountCents: deposit })
        .expect(200);
    }
    const balance = async (u: { http: ReturnType<typeof request.agent> }) =>
      (await u.http.get('/v1/auth/me').expect(200)).body.balanceCents as number;
    return { provider, client, service, balance };
  }

  it('exige autenticação', async () => {
    const http = request(app.getHttpServer());
    await http.get('/v1/bookings').expect(401);
    await http.post('/v1/bookings').send({}).expect(401);
    await http
      .post('/v1/users/me/deposit')
      .send({ amountCents: 1 })
      .expect(401);
  });

  describe('depósito', () => {
    it('só clientes depositam; o saldo aparece em /auth/me', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const client = await signUp(app, 'CLIENT');
      await provider.http
        .post('/v1/users/me/deposit')
        .send({ amountCents: 100 })
        .expect(403);

      const res = await client.http
        .post('/v1/users/me/deposit')
        .send({ amountCents: 2_500 })
        .expect(200);
      expect(res.body).toEqual({ balanceCents: 2_500 });
      expect((await client.http.get('/v1/auth/me')).body.balanceCents).toBe(
        2_500,
      );
    });

    it('rejeita valores inválidos e acima do limite', async () => {
      const client = await signUp(app, 'CLIENT');
      for (const amountCents of [0, -1, 1.5, '10']) {
        await client.http
          .post('/v1/users/me/deposit')
          .send({ amountCents })
          .expect(400);
      }
      await client.http
        .post('/v1/users/me/deposit')
        .send({ amountCents: 100_000_000 })
        .expect(200);
      for (let i = 0; i < 9; i++) {
        await client.http
          .post('/v1/users/me/deposit')
          .send({ amountCents: 100_000_000 })
          .expect(200);
      }
      await client.http
        .post('/v1/users/me/deposit')
        .send({ amountCents: 1 })
        .expect(422);
    });
  });

  describe('criar reserva', () => {
    it('debita o cliente, credita o prestador e devolve a reserva', async () => {
      const { provider, client, service, balance } = await scenario();
      const res = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      expect(res.body).toMatchObject({
        clientId: client.id,
        providerId: provider.id,
        serviceId: service.id,
        serviceName: 'Corte de cabelo',
        priceCents: 10_000,
        status: 'CONFIRMED',
      });
      expect(await balance(client)).toBe(40_000);
      expect(await balance(provider)).toBe(10_000);
    });

    it('só clientes reservam', async () => {
      const { provider, service } = await scenario();
      await provider.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(403);
    });

    it('saldo insuficiente devolve 422 e não mexe em nada', async () => {
      const { provider, client, service, balance } = await scenario(
        10_000,
        9_999,
      );
      await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(422);
      expect(await balance(client)).toBe(9_999);
      expect(await balance(provider)).toBe(0);
      expect((await client.http.get('/v1/bookings')).body.total).toBe(0);
    });

    it('rejeita dados inválidos, datas passadas e serviços inexistentes', async () => {
      const { client, service, balance } = await scenario();
      const send = (body: object) =>
        client.http.post('/v1/bookings').send(body);

      await send({ serviceId: 'x', scheduledAt: inHours(1) }).expect(400);
      await send({ serviceId: service.id, scheduledAt: 'amanhã' }).expect(400);
      await send({ serviceId: service.id, scheduledAt: inHours(-1) }).expect(
        400,
      );
      await send({
        serviceId: service.id,
        scheduledAt: inHours(1),
        clientId: 'outro',
      }).expect(400);
      await send({
        serviceId: '6f1c1b5e-1b5e-4b5e-8b5e-1b5e1b5e1b5e',
        scheduledAt: inHours(1),
      }).expect(404);
      expect(await balance(client)).toBe(50_000);
    });

    it('não reserva um serviço removido', async () => {
      const { provider, client, service } = await scenario();
      await provider.http.delete(`/v1/services/${service.id}`).expect(204);
      await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(404);
    });
  });

  describe('cancelar', () => {
    it('devolve o dinheiro uma única vez', async () => {
      const { provider, client, service, balance } = await scenario();
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      const cancelled = await client.http
        .post(`/v1/bookings/${body.id}/cancel`)
        .expect(200);
      expect(cancelled.body.status).toBe('CANCELLED');
      expect(await balance(client)).toBe(50_000);
      expect(await balance(provider)).toBe(0);

      await client.http.post(`/v1/bookings/${body.id}/cancel`).expect(409);
      expect(await balance(client)).toBe(50_000);
    });

    it('só o cliente dono cancela; outros recebem 404 ou 403', async () => {
      const { provider, client, service, balance } = await scenario();
      const stranger = await signUp(app, 'CLIENT');
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      await stranger.http.post(`/v1/bookings/${body.id}/cancel`).expect(404);
      await provider.http.post(`/v1/bookings/${body.id}/cancel`).expect(403);
      expect(await balance(client)).toBe(40_000);
    });

    it('não cancela uma reserva concluída', async () => {
      const { provider, client, service } = await scenario();
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);
      await provider.http.post(`/v1/bookings/${body.id}/complete`).expect(200);
      await client.http.post(`/v1/bookings/${body.id}/cancel`).expect(409);
    });
  });

  describe('concluir e reagendar', () => {
    it('o prestador do serviço conclui; ninguém mais', async () => {
      const { provider, client, service, balance } = await scenario();
      const otherProvider = await signUp(app, 'PROVIDER');
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      await client.http.post(`/v1/bookings/${body.id}/complete`).expect(403);
      await otherProvider.http
        .post(`/v1/bookings/${body.id}/complete`)
        .expect(404);
      const done = await provider.http
        .post(`/v1/bookings/${body.id}/complete`)
        .expect(200);
      expect(done.body.status).toBe('COMPLETED');
      await provider.http.post(`/v1/bookings/${body.id}/complete`).expect(409);
      expect(await balance(provider)).toBe(10_000);
    });

    it('o cliente dono reagenda enquanto ativa, só para o futuro', async () => {
      const { provider, client, service } = await scenario();
      const stranger = await signUp(app, 'CLIENT');
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);
      const next = inHours(72);

      await client.http
        .patch(`/v1/bookings/${body.id}`)
        .send({ scheduledAt: inHours(-1) })
        .expect(400);
      await stranger.http
        .patch(`/v1/bookings/${body.id}`)
        .send({ scheduledAt: next })
        .expect(404);
      await provider.http
        .patch(`/v1/bookings/${body.id}`)
        .send({ scheduledAt: next })
        .expect(403);

      const res = await client.http
        .patch(`/v1/bookings/${body.id}`)
        .send({ scheduledAt: next })
        .expect(200);
      expect(new Date(res.body.scheduledAt).toISOString()).toBe(next);

      await client.http.post(`/v1/bookings/${body.id}/cancel`).expect(200);
      await client.http
        .patch(`/v1/bookings/${body.id}`)
        .send({ scheduledAt: inHours(96) })
        .expect(409);
    });
  });

  describe('histórico', () => {
    it('cada um vê só o que é seu e pode filtrar por estado', async () => {
      const { provider, client, service } = await scenario(1_000, 100_000);
      const stranger = await signUp(app, 'CLIENT');
      const otherProvider = await signUp(app, 'PROVIDER');
      const ids: string[] = [];
      for (let i = 0; i < 3; i++) {
        const { body } = await client.http
          .post('/v1/bookings')
          .send({ serviceId: service.id, scheduledAt: inHours(24 + i) })
          .expect(201);
        ids.push(body.id);
      }
      await client.http.post(`/v1/bookings/${ids[0]}/cancel`).expect(200);

      const mine = await client.http.get('/v1/bookings').expect(200);
      expect(mine.body.total).toBe(3);
      expect(mine.body.items.map((b: { id: string }) => b.id)).toEqual(
        [...ids].reverse(),
      );

      expect((await provider.http.get('/v1/bookings')).body.total).toBe(3);
      expect((await stranger.http.get('/v1/bookings')).body.total).toBe(0);
      expect((await otherProvider.http.get('/v1/bookings')).body.total).toBe(0);

      const cancelled = await client.http
        .get('/v1/bookings?status=CANCELLED')
        .expect(200);
      expect(cancelled.body.items.map((b: { id: string }) => b.id)).toEqual([
        ids[0],
      ]);
      const page = await client.http
        .get('/v1/bookings?page=2&pageSize=2')
        .expect(200);
      expect(page.body).toMatchObject({ total: 3, page: 2 });
      expect(page.body.items).toHaveLength(1);

      await client.http.get('/v1/bookings?status=ATIVA').expect(400);
    });

    it('GET por id: participantes veem, os outros recebem 404', async () => {
      const { provider, client, service } = await scenario();
      const stranger = await signUp(app, 'CLIENT');
      const otherProvider = await signUp(app, 'PROVIDER');
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      await client.http.get(`/v1/bookings/${body.id}`).expect(200);
      await provider.http.get(`/v1/bookings/${body.id}`).expect(200);
      await stranger.http.get(`/v1/bookings/${body.id}`).expect(404);
      await otherProvider.http.get(`/v1/bookings/${body.id}`).expect(404);
      await client.http.get('/v1/bookings/nao-e-uuid').expect(400);
    });
  });
});
