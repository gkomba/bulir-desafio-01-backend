import { INestApplication } from '@nestjs/common';
import { createHash } from 'node:crypto';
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

  describe('categorias', () => {
    it('um serviço sem categoria fica em OTHER', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const res = await provider.http
        .post('/v1/services')
        .send(service)
        .expect(201);
      expect(res.body.category).toBe('OTHER');
    });

    it('guarda a categoria indicada, e o GET devolve-a', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const { body } = await provider.http
        .post('/v1/services')
        .send({ ...service, category: 'BEAUTY' })
        .expect(201);
      expect(body.category).toBe('BEAUTY');
      const get = await provider.http
        .get(`/v1/services/${body.id}`)
        .expect(200);
      expect(get.body.category).toBe('BEAUTY');
    });

    it('recusa uma categoria que não existe', async () => {
      const provider = await signUp(app, 'PROVIDER');
      await provider.http
        .post('/v1/services')
        .send({ ...service, category: 'CASA' })
        .expect(400);
      await provider.http.get('/v1/services?category=casa').expect(400);
    });

    it('só o dono muda a categoria', async () => {
      const owner = await signUp(app, 'PROVIDER');
      const other = await signUp(app, 'PROVIDER');
      const { body } = await owner.http
        .post('/v1/services')
        .send(service)
        .expect(201);

      await other.http
        .patch(`/v1/services/${body.id}`)
        .send({ category: 'HEALTH' })
        .expect(403);
      const ok = await owner.http
        .patch(`/v1/services/${body.id}`)
        .send({ category: 'HEALTH' })
        .expect(200);
      expect(ok.body).toMatchObject({ ...service, category: 'HEALTH' });
      await owner.http
        .patch(`/v1/services/${body.id}`)
        .send({ category: 'x' })
        .expect(400);
    });

    it('o cliente não cria nem muda categorias', async () => {
      const client = await signUp(app, 'CLIENT');
      await client.http
        .post('/v1/services')
        .send({ ...service, category: 'HOME' })
        .expect(403);
    });

    it('filtra o catálogo por categoria, com o total e a paginação certos', async () => {
      const a = await signUp(app, 'PROVIDER');
      const b = await signUp(app, 'PROVIDER');
      const client = await signUp(app, 'CLIENT');
      const criar = (u: typeof a, name: string, category?: string) =>
        u.http
          .post('/v1/services')
          .send({ ...service, name, ...(category && { category }) })
          .expect(201);
      await criar(a, 'Corte 1', 'BEAUTY');
      await criar(a, 'Corte 2', 'BEAUTY');
      await criar(b, 'Corte 3', 'BEAUTY');
      await criar(a, 'Massagem', 'HEALTH');
      await criar(b, 'Sem categoria');

      const beauty = await client.http
        .get('/v1/services?category=BEAUTY')
        .expect(200);
      expect(beauty.body.total).toBe(3);
      expect(beauty.body.items.map((s: { name: string }) => s.name)).toEqual([
        'Corte 3',
        'Corte 2',
        'Corte 1',
      ]);

      const doA = await client.http
        .get(`/v1/services?category=BEAUTY&providerId=${a.id}`)
        .expect(200);
      expect(doA.body.total).toBe(2);

      const pagina = await client.http
        .get('/v1/services?category=BEAUTY&page=2&pageSize=2')
        .expect(200);
      expect(pagina.body).toMatchObject({ total: 3, page: 2 });
      expect(pagina.body.items).toHaveLength(1);

      expect(
        (await client.http.get('/v1/services?category=OTHER').expect(200)).body
          .total,
      ).toBe(1);
      expect(
        (await client.http.get('/v1/services?category=AUTOMOTIVE').expect(200))
          .body.total,
      ).toBe(0);
      expect(
        (await client.http.get('/v1/services').expect(200)).body.total,
      ).toBe(5);
    });
  });

  describe('imagens (Cloudinary)', () => {
    const IMAGEM =
      'https://res.cloudinary.com/nuvem-teste/image/upload/v1700000000/bulir/services/abc123.jpg';
    const OUTRA =
      'https://res.cloudinary.com/nuvem-teste/image/upload/v1700000001/bulir/services/def456.png';

    describe('autorização de envio', () => {
      it('o prestador recebe o necessário para enviar a imagem, com a assinatura certa', async () => {
        const provider = await signUp(app, 'PROVIDER');
        const res = await provider.http
          .post('/v1/services/image-signature')
          .expect(200);

        expect(res.body).toMatchObject({
          uploadUrl: 'https://api.cloudinary.com/v1_1/nuvem-teste/image/upload',
          apiKey: 'chave-teste',
          folder: 'bulir/services',
          allowedFormats: 'jpg,jpeg,png,webp',
        });
        const esperada = createHash('sha1')
          .update(
            `allowed_formats=jpg,jpeg,png,webp&folder=bulir/services&timestamp=${res.body.timestamp}segredo-teste`,
          )
          .digest('hex');
        expect(res.body.signature).toBe(esperada);
        expect(Math.abs(res.body.timestamp - Date.now() / 1000)).toBeLessThan(
          30,
        );
      });

      it('nunca devolve o segredo', async () => {
        const provider = await signUp(app, 'PROVIDER');
        const res = await provider.http
          .post('/v1/services/image-signature')
          .expect(200);
        expect(JSON.stringify(res.body)).not.toContain('segredo-teste');
        expect(Object.keys(res.body).sort()).toEqual([
          'allowedFormats',
          'apiKey',
          'folder',
          'signature',
          'timestamp',
          'uploadUrl',
        ]);
      });

      it('só os prestadores a pedem: o cliente recebe 403 e quem não entrou 401', async () => {
        const client = await signUp(app, 'CLIENT');
        await client.http.post('/v1/services/image-signature').expect(403);
        await request(app.getHttpServer())
          .post('/v1/services/image-signature')
          .expect(401);
      });

      it('sem o Cloudinary configurado, responde 503', async () => {
        const { app: semConfig } = await createTestApp();
        // O Cloudinary lê-se do ambiente a cada pedido, por isso basta esvaziá-lo agora.
        const antes = process.env.CLOUDINARY_CLOUD_NAME;
        process.env.CLOUDINARY_CLOUD_NAME = '';
        try {
          const provider = await signUp(semConfig, 'PROVIDER');
          const res = await provider.http
            .post('/v1/services/image-signature')
            .expect(503);
          expect(res.body.message).toMatch(/não está disponível/);
        } finally {
          // Atribuir `undefined` deixaria a string "undefined" no ambiente.
          if (antes === undefined) delete process.env.CLOUDINARY_CLOUD_NAME;
          else process.env.CLOUDINARY_CLOUD_NAME = antes;
          await semConfig.close();
        }
      });
    });

    it('um serviço novo não tem imagem', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const res = await provider.http
        .post('/v1/services')
        .send(service)
        .expect(201);
      expect(res.body.imageUrl).toBeNull();
    });

    it('cria com uma imagem enviada, e o GET e a lista devolvem-na', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const { body } = await provider.http
        .post('/v1/services')
        .send({ ...service, imageUrl: IMAGEM })
        .expect(201);
      expect(body.imageUrl).toBe(IMAGEM);

      const get = await provider.http
        .get(`/v1/services/${body.id}`)
        .expect(200);
      expect(get.body.imageUrl).toBe(IMAGEM);
      const lista = await provider.http.get('/v1/services').expect(200);
      expect(lista.body.items[0].imageUrl).toBe(IMAGEM);
    });

    it.each([
      [
        'de outro anfitrião',
        'https://evil.com/nuvem-teste/image/upload/v1/bulir/services/a.jpg',
      ],
      [
        'em http',
        'http://res.cloudinary.com/nuvem-teste/image/upload/v1/bulir/services/a.jpg',
      ],
      [
        'de outra conta Cloudinary',
        'https://res.cloudinary.com/outra/image/upload/v1/bulir/services/a.jpg',
      ],
      [
        'de outra pasta',
        'https://res.cloudinary.com/nuvem-teste/image/upload/v1/outra/a.jpg',
      ],
      [
        'que não é uma imagem',
        'https://res.cloudinary.com/nuvem-teste/image/upload/v1/bulir/services/a.svg',
      ],
      [
        'com parâmetros',
        'https://res.cloudinary.com/nuvem-teste/image/upload/v1/bulir/services/a.jpg?x=1',
      ],
      ['javascript:', 'javascript:alert(1)'],
    ])('recusa criar com um endereço %s', async (_nome, imageUrl) => {
      const provider = await signUp(app, 'PROVIDER');
      const res = await provider.http
        .post('/v1/services')
        .send({ ...service, imageUrl })
        .expect(400);
      expect(res.body.message).toMatch(/imagem/);
      expect(
        (await provider.http.get('/v1/services').expect(200)).body.total,
      ).toBe(0);
    });

    it('recusa um imageUrl que não é texto ou é demasiado longo', async () => {
      const provider = await signUp(app, 'PROVIDER');
      await provider.http
        .post('/v1/services')
        .send({ ...service, imageUrl: 123 })
        .expect(400);
      await provider.http
        .post('/v1/services')
        .send({ ...service, imageUrl: `https://x.com/${'a'.repeat(500)}` })
        .expect(400);
    });

    it('o dono põe, muda e tira a imagem', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const { body } = await provider.http
        .post('/v1/services')
        .send(service)
        .expect(201);
      const patch = (corpo: object) =>
        provider.http.patch(`/v1/services/${body.id}`).send(corpo);

      expect(
        (await patch({ imageUrl: IMAGEM }).expect(200)).body.imageUrl,
      ).toBe(IMAGEM);
      expect((await patch({ imageUrl: OUTRA }).expect(200)).body.imageUrl).toBe(
        OUTRA,
      );
      expect(
        (await patch({ name: 'Novo nome' }).expect(200)).body.imageUrl,
      ).toBe(OUTRA);
      const sem = await patch({ imageUrl: null }).expect(200);
      expect(sem.body).toMatchObject({ imageUrl: null, name: 'Novo nome' });
    });

    it('recusa um imageUrl vazio no PATCH, tal como ao criar', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const { body } = await provider.http
        .post('/v1/services')
        .send({ ...service, imageUrl: IMAGEM })
        .expect(201);
      await provider.http
        .patch(`/v1/services/${body.id}`)
        .send({ imageUrl: '' })
        .expect(400);
      await provider.http
        .post('/v1/services')
        .send({ ...service, imageUrl: '' })
        .expect(400);
      expect(
        (await provider.http.get(`/v1/services/${body.id}`).expect(200)).body
          .imageUrl,
      ).toBe(IMAGEM);
    });

    it('um PATCH só com imageUrl conta como alteração (não dá 400 de "nada a alterar")', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const { body } = await provider.http
        .post('/v1/services')
        .send(service)
        .expect(201);
      await provider.http
        .patch(`/v1/services/${body.id}`)
        .send({ imageUrl: IMAGEM })
        .expect(200);
    });

    it('recusa mudar para um endereço estranho, e a imagem anterior fica', async () => {
      const provider = await signUp(app, 'PROVIDER');
      const { body } = await provider.http
        .post('/v1/services')
        .send({ ...service, imageUrl: IMAGEM })
        .expect(201);
      await provider.http
        .patch(`/v1/services/${body.id}`)
        .send({ imageUrl: 'https://evil.com/x.jpg' })
        .expect(400);
      expect(
        (await provider.http.get(`/v1/services/${body.id}`).expect(200)).body
          .imageUrl,
      ).toBe(IMAGEM);
    });

    it('só o dono muda a imagem; o cliente nem cria serviços', async () => {
      const owner = await signUp(app, 'PROVIDER');
      const other = await signUp(app, 'PROVIDER');
      const client = await signUp(app, 'CLIENT');
      const { body } = await owner.http
        .post('/v1/services')
        .send(service)
        .expect(201);

      await other.http
        .patch(`/v1/services/${body.id}`)
        .send({ imageUrl: IMAGEM })
        .expect(403);
      await client.http
        .post('/v1/services')
        .send({ ...service, imageUrl: IMAGEM })
        .expect(403);
      expect(
        (await owner.http.get(`/v1/services/${body.id}`)).body.imageUrl,
      ).toBeNull();
    });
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
