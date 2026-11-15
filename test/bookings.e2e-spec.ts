import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { MAX_BALANCE_CENTS } from '../src/modules/users/domain/user.repository.js';
import type { InMemoryUserRepository } from '../src/modules/users/testing/in-memory-user.repository.js';
import { createTestApp, signUp, topUp } from './support/create-test-app.js';

const inHours = (h: number) =>
  new Date(Date.now() + h * 3_600_000).toISOString();

describe('Reservas (e2e)', () => {
  let app: INestApplication<App>;
  let users: InMemoryUserRepository;

  beforeEach(async () => {
    ({ app, users } = await createTestApp());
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
    if (deposit > 0) await topUp(client, deposit);
    const balance = async (u: { http: ReturnType<typeof request.agent> }) =>
      (await u.http.get('/v1/auth/me').expect(200)).body.balanceCents as number;
    return { provider, client, service, balance };
  }

  it('exige autenticação', async () => {
    const http = request(app.getHttpServer());
    await http.get('/v1/bookings').expect(401);
    await http.post('/v1/bookings').send({}).expect(401);
    await http
      .post('/v1/payments')
      .send({ amountCents: 1, method: 'CARD' })
      .expect(401);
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

  describe('nomes do cliente e do prestador', () => {
    const nome = async (u: { http: ReturnType<typeof request.agent> }) =>
      (await u.http.get('/v1/auth/me').expect(200)).body.fullName as string;

    it('a reserva criada traz o nome das duas partes', async () => {
      const { provider, client, service } = await scenario();
      const res = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      expect(res.body.clientName).toBe(await nome(client));
      expect(res.body.providerName).toBe(await nome(provider));
    });

    it('o histórico do cliente e o do prestador mostram os nomes', async () => {
      const { provider, client, service } = await scenario(1_000, 100_000);
      for (let i = 0; i < 2; i++) {
        await client.http
          .post('/v1/bookings')
          .send({ serviceId: service.id, scheduledAt: inHours(24 + i) })
          .expect(201);
      }
      const esperado = {
        clientName: await nome(client),
        providerName: await nome(provider),
      };

      for (const u of [client, provider]) {
        const { body } = await u.http.get('/v1/bookings').expect(200);
        expect(body.items).toHaveLength(2);
        for (const item of body.items) expect(item).toMatchObject(esperado);
      }
    });

    it('o GET por id, o cancelamento e a conclusão também trazem os nomes', async () => {
      const { provider, client, service } = await scenario(1_000, 100_000);
      const esperado = {
        clientName: await nome(client),
        providerName: await nome(provider),
      };
      const criar = async () =>
        (
          await client.http
            .post('/v1/bookings')
            .send({ serviceId: service.id, scheduledAt: inHours(24) })
            .expect(201)
        ).body.id as string;
      const [paraCancelar, paraConcluir] = [await criar(), await criar()];

      expect(
        (await provider.http.get(`/v1/bookings/${paraCancelar}`).expect(200))
          .body,
      ).toMatchObject(esperado);
      expect(
        (
          await client.http
            .post(`/v1/bookings/${paraCancelar}/cancel`)
            .expect(200)
        ).body,
      ).toMatchObject(esperado);
      expect(
        (
          await provider.http
            .post(`/v1/bookings/${paraConcluir}/complete`)
            .expect(200)
        ).body,
      ).toMatchObject(esperado);
    });

    it('um desconhecido não vê a reserva, nem os nomes', async () => {
      const { client, service } = await scenario();
      const stranger = await signUp(app, 'CLIENT');
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      const res = await stranger.http
        .get(`/v1/bookings/${body.id}`)
        .expect(404);
      expect(JSON.stringify(res.body)).not.toContain(await nome(client));
    });

    it('cada parte só vê o nome da outra: nunca o e-mail, o NIF nem o saldo', async () => {
      const { provider, client, service } = await scenario();
      await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);
      const perfil = async (u: { http: ReturnType<typeof request.agent> }) =>
        (await u.http.get('/v1/auth/me').expect(200)).body as {
          email: string;
          nif: string | null;
        };
      const [doCliente, doPrestador] = [
        await perfil(client),
        await perfil(provider),
      ];
      expect(doPrestador.nif).toBeTruthy();

      const vistoPeloPrestador = JSON.stringify(
        (await provider.http.get('/v1/bookings').expect(200)).body,
      );
      const vistoPeloCliente = JSON.stringify(
        (await client.http.get('/v1/bookings').expect(200)).body,
      );

      // O prestador não vê o e-mail do cliente; o cliente não vê o e-mail nem o NIF do prestador.
      expect(vistoPeloPrestador).not.toContain(doCliente.email);
      expect(vistoPeloCliente).not.toContain(doPrestador.email);
      expect(vistoPeloCliente).not.toContain(doPrestador.nif!);
      for (const texto of [vistoPeloPrestador, vistoPeloCliente]) {
        expect(texto).not.toContain('passwordHash');
        expect(texto).not.toContain('balanceCents');
      }
    });

    it('a reserva tem exatamente estes campos, e nenhum a mais', async () => {
      const { client, service } = await scenario();
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      expect(Object.keys(body).sort()).toEqual(
        [
          'cancelledAt',
          'clientId',
          'clientName',
          'completedAt',
          'createdAt',
          'id',
          'priceCents',
          'providerId',
          'providerName',
          'scheduledAt',
          'serviceId',
          'serviceName',
          'status',
          'updatedAt',
        ].sort(),
      );
    });
  });

  describe('Idempotency-Key', () => {
    it('repetir o pedido devolve a mesma reserva (200) e só cobra uma vez', async () => {
      const { provider, client, service, balance } = await scenario();
      const scheduledAt = inHours(24); // um retry reenvia o mesmo corpo
      const send = () =>
        client.http
          .post('/v1/bookings')
          .set('Idempotency-Key', 'reserva-1')
          .send({ serviceId: service.id, scheduledAt: scheduledAt });

      const first = await send().expect(201);
      const second = await send().expect(200);

      expect(second.body.id).toBe(first.body.id);
      expect(second.headers['idempotent-replayed']).toBe('true');
      expect(first.headers['idempotent-replayed']).toBeUndefined();
      expect(await balance(client)).toBe(40_000);
      expect(await balance(provider)).toBe(10_000);
      expect((await client.http.get('/v1/bookings')).body.total).toBe(1);
    });

    it('sem chave, dois pedidos iguais são duas reservas', async () => {
      const { client, service, balance } = await scenario();
      const send = () =>
        client.http
          .post('/v1/bookings')
          .send({ serviceId: service.id, scheduledAt: inHours(24) });
      await send().expect(201);
      await send().expect(201);
      expect(await balance(client)).toBe(30_000);
    });

    it('a mesma chave com outro serviço ou outra data devolve 409 e não cobra', async () => {
      const { provider, client, service, balance } = await scenario();
      const when = inHours(24);
      await client.http
        .post('/v1/bookings')
        .set('Idempotency-Key', 'k')
        .send({ serviceId: service.id, scheduledAt: when })
        .expect(201);
      const { body: other } = await provider.http
        .post('/v1/services')
        .send({ name: 'Barba', description: 'Aparar', priceCents: 1_000 })
        .expect(201);

      await client.http
        .post('/v1/bookings')
        .set('Idempotency-Key', 'k')
        .send({ serviceId: other.id, scheduledAt: when })
        .expect(409);
      await client.http
        .post('/v1/bookings')
        .set('Idempotency-Key', 'k')
        .send({ serviceId: service.id, scheduledAt: inHours(48) })
        .expect(409);
      expect(await balance(client)).toBe(40_000);
    });

    it('rejeita chaves com formato inválido', async () => {
      const { client, service, balance } = await scenario();
      for (const key of ['com espaços', 'a'.repeat(65), 'ção']) {
        await client.http
          .post('/v1/bookings')
          .set('Idempotency-Key', key)
          .send({ serviceId: service.id, scheduledAt: inHours(24) })
          .expect(400);
      }
      expect(await balance(client)).toBe(50_000);
    });

    it('uma recusa por falta de saldo não queima a chave', async () => {
      const { client, service, balance } = await scenario(10_000, 0);
      const scheduledAt = inHours(24);
      const send = () =>
        client.http
          .post('/v1/bookings')
          .set('Idempotency-Key', 'k')
          .send({ serviceId: service.id, scheduledAt: scheduledAt });

      await send().expect(422);
      await topUp(client, 10_000);
      await send().expect(201);
      expect(await balance(client)).toBe(0);
    });

    it('repetir depois de cancelar devolve a reserva cancelada, sem cobrar', async () => {
      const { client, service, balance } = await scenario();
      const scheduledAt = inHours(24);
      const send = () =>
        client.http
          .post('/v1/bookings')
          .set('Idempotency-Key', 'k')
          .send({ serviceId: service.id, scheduledAt: scheduledAt });
      const { body } = await send().expect(201);
      await client.http.post(`/v1/bookings/${body.id}/cancel`).expect(200);

      const replay = await send().expect(200);
      expect(replay.body).toMatchObject({ id: body.id, status: 'CANCELLED' });
      expect(await balance(client)).toBe(50_000);
    });

    it('a mesma chave de outro cliente é independente', async () => {
      const { provider, client, service } = await scenario();
      const other = await signUp(app, 'CLIENT');
      await topUp(other, 50_000);
      const when = inHours(24);
      const send = (c: typeof client) =>
        c.http
          .post('/v1/bookings')
          .set('Idempotency-Key', 'k')
          .send({ serviceId: service.id, scheduledAt: when });

      const a = await send(client).expect(201);
      const b = await send(other).expect(201);
      expect(b.body.id).not.toBe(a.body.id);
      expect((await provider.http.get('/v1/bookings')).body.total).toBe(2);
    });

    it('a chave de idempotência nunca aparece nas respostas', async () => {
      const { provider, client, service } = await scenario();
      const created = await client.http
        .post('/v1/bookings')
        .set('Idempotency-Key', 'segredo-1')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);
      const id = created.body.id;

      const responses = [
        created,
        await client.http.get(`/v1/bookings/${id}`),
        await client.http.get('/v1/bookings'),
        await client.http
          .patch(`/v1/bookings/${id}`)
          .send({ scheduledAt: inHours(30) }),
        await provider.http.post(`/v1/bookings/${id}/complete`),
      ];
      for (const res of responses) {
        expect(JSON.stringify(res.body)).not.toContain('idempotencyKey');
        expect(JSON.stringify(res.body)).not.toContain('segredo-1');
      }
    });
  });

  describe('teto de saldo do prestador (50 000 000,00 Kz)', () => {
    it('a reserva que levaria o prestador acima do teto dá 422 e não cobra o cliente', async () => {
      const { provider, client, service, balance } = await scenario();
      await users.setBalance(provider.id, MAX_BALANCE_CENTS - 9_999);

      const res = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(422);

      expect(res.body.message).toMatch(/limite de saldo/);
      expect(await balance(client)).toBe(50_000);
      expect(await balance(provider)).toBe(MAX_BALANCE_CENTS - 9_999);
      expect((await client.http.get('/v1/bookings')).body.total).toBe(0);
    });

    it('aceita quando o prestador fica exatamente no teto', async () => {
      const { provider, client, service, balance } = await scenario();
      await users.setBalance(provider.id, MAX_BALANCE_CENTS - 10_000);

      await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);

      expect(await balance(provider)).toBe(5_000_000_000);
    });

    it('o reembolso de um cancelamento não é limitado pelo teto', async () => {
      const { client, service, balance } = await scenario();
      const { body } = await client.http
        .post('/v1/bookings')
        .send({ serviceId: service.id, scheduledAt: inHours(24) })
        .expect(201);
      await users.setBalance(client.id, MAX_BALANCE_CENTS);

      await client.http.post(`/v1/bookings/${body.id}/cancel`).expect(200);

      expect(await balance(client)).toBe(MAX_BALANCE_CENTS + 10_000);
    });
  });
});
