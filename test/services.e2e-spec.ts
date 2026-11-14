import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { createTestApp, signUp } from './support/create-test-app.js';

const service = {
  name: 'Corte de cabelo',
  description: 'Corte masculino',
  priceCents: 500_000,
};

describe('Serviços (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    ({ app } = await createTestApp());
  });

  afterEach(async () => {
    await app.close();
  });

  it('exige autenticação em todas as rotas', async () => {
    const http = request(app.getHttpServer());
    await http.get('/v1/services').expect(401);
    await http.post('/v1/services').send(service).expect(401);
    await http.patch('/v1/services/x').send({ name: 'abc' }).expect(401);
    await http.delete('/v1/services/x').expect(401);
  });

  it('o prestador cria o serviço e fica associado a ele via token', async () => {
    const provider = await signUp(app, 'PROVIDER');
    const res = await provider.http
      .post('/v1/services')
      .send(service)
      .expect(201);
    expect(res.body).toMatchObject({ ...service, providerId: provider.id });
  });

  it('o cliente não pode criar, alterar nem remover serviços', async () => {
    const provider = await signUp(app, 'PROVIDER');
    const client = await signUp(app, 'CLIENT');
    const { body } = await provider.http
      .post('/v1/services')
      .send(service)
      .expect(201);

    await client.http.post('/v1/services').send(service).expect(403);
    await client.http
      .patch(`/v1/services/${body.id}`)
      .send({ name: 'Hack' })
      .expect(403);
    await client.http.delete(`/v1/services/${body.id}`).expect(403);
  });

  it('qualquer utilizador autenticado lista e consulta serviços', async () => {
    const provider = await signUp(app, 'PROVIDER');
    const client = await signUp(app, 'CLIENT');
    const { body } = await provider.http
      .post('/v1/services')
      .send(service)
      .expect(201);

    const list = await client.http.get('/v1/services').expect(200);
    expect(list.body).toMatchObject({ total: 1, page: 1, pageSize: 20 });
    expect(list.body.items[0].id).toBe(body.id);
    await client.http.get(`/v1/services/${body.id}`).expect(200);
  });

  it('pagina e filtra por prestador', async () => {
    const a = await signUp(app, 'PROVIDER');
    const b = await signUp(app, 'PROVIDER');
    for (let i = 1; i <= 3; i++) {
      await a.http
        .post('/v1/services')
        .send({ ...service, name: `A${i} serv` })
        .expect(201);
    }
    await b.http
      .post('/v1/services')
      .send({ ...service, name: 'B1 serv' })
      .expect(201);

    const page = await a.http.get('/v1/services?page=2&pageSize=2').expect(200);
    expect(page.body).toMatchObject({ total: 4, page: 2, pageSize: 2 });
    expect(page.body.items).toHaveLength(2);

    const onlyB = await a.http
      .get(`/v1/services?providerId=${b.id}`)
      .expect(200);
    expect(onlyB.body.total).toBe(1);
  });

  it('rejeita dados inválidos e campos desconhecidos', async () => {
    const provider = await signUp(app, 'PROVIDER');
    await provider.http
      .post('/v1/services')
      .send({ ...service, priceCents: 10.5 })
      .expect(400);
    await provider.http
      .post('/v1/services')
      .send({ ...service, providerId: 'outro' })
      .expect(400);
    await provider.http.get('/v1/services?pageSize=1000').expect(400);
    await provider.http.get('/v1/services/nao-e-uuid').expect(400);
  });

  it('só o dono altera o serviço; PATCH vazio é rejeitado', async () => {
    const owner = await signUp(app, 'PROVIDER');
    const other = await signUp(app, 'PROVIDER');
    const { body } = await owner.http
      .post('/v1/services')
      .send(service)
      .expect(201);

    await other.http
      .patch(`/v1/services/${body.id}`)
      .send({ name: 'Roubado' })
      .expect(403);
    await owner.http.patch(`/v1/services/${body.id}`).send({}).expect(400);
    const updated = await owner.http
      .patch(`/v1/services/${body.id}`)
      .send({ priceCents: 750_000 })
      .expect(200);
    expect(updated.body).toMatchObject({ ...service, priceCents: 750_000 });
  });

  it('só o dono remove; depois de removido devolve 404', async () => {
    const owner = await signUp(app, 'PROVIDER');
    const other = await signUp(app, 'PROVIDER');
    const { body } = await owner.http
      .post('/v1/services')
      .send(service)
      .expect(201);

    await other.http.delete(`/v1/services/${body.id}`).expect(403);
    await owner.http.delete(`/v1/services/${body.id}`).expect(204);
    await owner.http.get(`/v1/services/${body.id}`).expect(404);
    await owner.http.delete(`/v1/services/${body.id}`).expect(404);
    const list = await owner.http.get('/v1/services').expect(200);
    expect(list.body.total).toBe(0);
  });

  it('devolve 404 para um id válido que não existe', async () => {
    const provider = await signUp(app, 'PROVIDER');
    await provider.http
      .get('/v1/services/6f1c1b5e-1b5e-4b5e-8b5e-1b5e1b5e1b5e')
      .expect(404);
  });
});
