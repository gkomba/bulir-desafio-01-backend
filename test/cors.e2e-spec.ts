import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { createTestApp } from './support/create-test-app.js';

const WEB = 'http://localhost:5173';
const EXPO_WEB = 'http://localhost:8081';
const ESTRANHA = 'http://site-mau.exemplo.com';

describe('CORS (e2e)', () => {
  let app: INestApplication<App>;
  let aberta = false;

  const arrancar = async (origens?: string) => {
    if (origens === undefined) delete process.env.CORS_ORIGINS;
    else process.env.CORS_ORIGINS = origens;
    ({ app } = await createTestApp());
    aberta = true;
  };

  afterEach(async () => {
    delete process.env.CORS_ORIGINS;
    if (aberta) await app.close();
    aberta = false;
  });

  const preflight = (origin: string, headers = 'content-type,x-client-type') =>
    request(app.getHttpServer())
      .options('/v1/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', headers);

  describe('com origens configuradas', () => {
    beforeEach(() => arrancar(`${WEB},${EXPO_WEB}`));

    it.each([WEB, EXPO_WEB])(
      'a pré-verificação de %s é aceite',
      async (origem) => {
        const res = await preflight(origem).expect(204);
        expect(res.headers['access-control-allow-origin']).toBe(origem);
        expect(res.headers['access-control-allow-credentials']).toBe('true');
        expect(res.headers['access-control-max-age']).toBe('600');
        expect(res.headers['vary']).toMatch(/Origin/i);
      },
    );

    it('autoriza os cabeçalhos e os métodos que a app usa', async () => {
      const res = await preflight(
        EXPO_WEB,
        'content-type,authorization,x-client-type,idempotency-key',
      ).expect(204);
      const cabecalhos = String(
        res.headers['access-control-allow-headers'],
      ).toLowerCase();
      for (const h of [
        'content-type',
        'authorization',
        'x-client-type',
        'idempotency-key',
      ]) {
        expect(cabecalhos).toContain(h);
      }
      expect(String(res.headers['access-control-allow-methods'])).toMatch(
        /PATCH/,
      );
    });

    it('uma origem não autorizada não recebe permissão', async () => {
      const res = await preflight(ESTRANHA);
      // Sem Access-Control-Allow-Origin o navegador bloqueia, seja qual for o resto.
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('uma origem parecida mas diferente (outra porta, outro esquema) também não', async () => {
      for (const origem of [
        'http://localhost:5174',
        'https://localhost:5173',
        'http://localhost',
      ]) {
        const res = await preflight(origem);
        expect(res.headers['access-control-allow-origin']).toBeUndefined();
      }
    });

    it('um pedido real de uma origem autorizada traz os cabeçalhos CORS', async () => {
      const res = await request(app.getHttpServer())
        .get('/health')
        .set('Origin', EXPO_WEB)
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBe(EXPO_WEB);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('um pedido real de uma origem estranha continua a ser atendido, mas sem cabeçalhos CORS', async () => {
      const res = await request(app.getHttpServer())
        .get('/health')
        .set('Origin', ESTRANHA)
        .expect(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('sem Origin (app nativa, curl), nada muda', async () => {
      const res = await request(app.getHttpServer()).get('/health').expect(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('o login da app, vindo do Expo web, devolve os tokens no corpo e os cabeçalhos CORS', async () => {
      const credenciais = {
        email: 'ana@exemplo.com',
        password: 'senha-forte-123',
      };
      await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ ...credenciais, fullName: 'Ana Silva', role: 'CLIENT' })
        .expect(201);

      const res = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .set('Origin', EXPO_WEB)
        .set('X-Client-Type', 'mobile')
        .send(credenciais)
        .expect(200);

      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.headers['access-control-allow-origin']).toBe(EXPO_WEB);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('o erro 401 também leva os cabeçalhos CORS, para a app conseguir ler a resposta', async () => {
      const res = await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Origin', EXPO_WEB)
        .expect(401);
      expect(res.headers['access-control-allow-origin']).toBe(EXPO_WEB);
    });

    it('a origem "null" (iframe isolado) não recebe permissão', async () => {
      const res = await preflight('null');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('a pré-verificação não é limitada pelo rate limit do login (5 por minuto)', async () => {
      for (let i = 0; i < 12; i++) await preflight(EXPO_WEB).expect(204);
    });

    it('a pré-verificação não exige autenticação', async () => {
      await request(app.getHttpServer())
        .options('/v1/bookings')
        .set('Origin', EXPO_WEB)
        .set('Access-Control-Request-Method', 'POST')
        .expect(204);
    });
  });

  describe.each([
    ['sem CORS_ORIGINS', undefined],
    ['com CORS_ORIGINS vazia', ''],
    ['com CORS_ORIGINS só com espaços', '   '],
  ])('%s, usa a origem do FRONTEND_URL', (_nome, valor) => {
    beforeEach(() => arrancar(valor));

    it('autoriza só o frontend configurado (http://front.test nos testes)', async () => {
      const ok = await preflight('http://front.test').expect(204);
      expect(ok.headers['access-control-allow-origin']).toBe(
        'http://front.test',
      );
      const nao = await preflight(EXPO_WEB);
      expect(nao.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('configuração errada', () => {
    it('recusa arrancar com "*", em vez de abrir a API a todos', async () => {
      process.env.CORS_ORIGINS = '*';
      await expect(createTestApp()).rejects.toThrow(
        /CORS_ORIGINS não pode ser "\*"/,
      );
    });

    it('recusa arrancar com um endereço inválido, a dizer qual a variável', async () => {
      process.env.CORS_ORIGINS = 'localhost:5173';
      await expect(createTestApp()).rejects.toThrow(
        /CORS_ORIGINS tem um endereço inválido/,
      );
    });
  });
});
