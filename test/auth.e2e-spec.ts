import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { FakeMailSender } from '../src/modules/auth/testing/fake-mail-sender.js';
import { createTestApp } from './support/create-test-app.js';

const body = {
  fullName: 'Ana Silva',
  email: 'ana@exemplo.com',
  password: 'senha-forte-123',
  role: 'CLIENT',
};

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let mail: FakeMailSender;

  beforeEach(async () => {
    ({ app, mail } = await createTestApp());
  });

  afterEach(async () => {
    vi.useRealTimers();
    await app.close();
  });

  it('bloqueia rota protegida sem cookie', () =>
    request(app.getHttpServer()).get('/v1/auth/me').expect(401));

  it('valida o corpo do registo', () =>
    request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ ...body, email: 'invalido', extra: 1 })
      .expect(400));

  it('regista, faz login com cookie http-only e lê /auth/me via @User', async () => {
    const http = request.agent(app.getHttpServer());

    await http.post('/v1/auth/register').send(body).expect(201);
    const login = await http
      .post('/v1/auth/login')
      .send({ email: body.email, password: body.password })
      .expect(200);

    const cookie = (login.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/access_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(login.body).not.toHaveProperty('passwordHash');

    const me = await http.get('/v1/auth/me').expect(200);
    expect(me.body).toMatchObject({ email: body.email, role: 'CLIENT' });

    await http.post('/v1/auth/logout').expect(204);
    await http.get('/v1/auth/me').expect(401);
  });

  describe('login por NIF', () => {
    const provider = {
      fullName: 'Paulo Barbeiro',
      nif: '123456789',
      email: 'paulo@exemplo.com',
      password: 'senha-forte-123',
      role: 'PROVIDER',
    };

    it('o prestador entra com o NIF e a senha, em minúsculas ou não', async () => {
      const http = request.agent(app.getHttpServer());
      await http.post('/v1/auth/register').send(provider).expect(201);

      const login = await http
        .post('/v1/auth/login')
        .send({ nif: ' 123456789 ', password: provider.password })
        .expect(200);

      expect(login.body).toMatchObject({
        email: provider.email,
        role: 'PROVIDER',
      });
      expect(login.headers['set-cookie']).toBeDefined();
      await http.get('/v1/auth/me').expect(200);
    });

    it('recusa a senha errada e um NIF que não existe, com o mesmo 401', async () => {
      const http = request.agent(app.getHttpServer());
      await http.post('/v1/auth/register').send(provider).expect(201);

      const wrongPassword = await http
        .post('/v1/auth/login')
        .send({ nif: provider.nif, password: 'errada-errada' })
        .expect(401);
      const unknownNif = await http
        .post('/v1/auth/login')
        .send({ nif: '000000000', password: provider.password })
        .expect(401);

      expect(unknownNif.body).toEqual(wrongPassword.body);
    });

    it('um cliente não tem NIF: só entra com o e-mail', async () => {
      const http = request.agent(app.getHttpServer());
      await http.post('/v1/auth/register').send(body).expect(201);

      await http
        .post('/v1/auth/login')
        .send({ nif: '123456789', password: body.password })
        .expect(401);
    });

    it('recusa e-mail e NIF no mesmo pedido', () =>
      request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: provider.email,
          nif: provider.nif,
          password: provider.password,
        })
        .expect(400));
  });

  it('recupera a senha: forgot-password sempre 202 e reset muda a senha', async () => {
    const http = request.agent(app.getHttpServer());
    await http.post('/v1/auth/register').send(body).expect(201);

    await http
      .post('/v1/auth/forgot-password')
      .send({ email: 'ninguem@exemplo.com' })
      .expect(202);
    expect(mail.sent).toHaveLength(0);

    await http
      .post('/v1/auth/forgot-password')
      .send({ email: body.email })
      .expect(202);
    const token = new URL(mail.sent[0].resetUrl).searchParams.get('token');

    await http
      .post('/v1/auth/reset-password')
      .send({ token, password: 'nova-senha-456' })
      .expect(204);
    await http
      .post('/v1/auth/reset-password')
      .send({ token, password: 'outra-senha-789' })
      .expect(400);
    await http
      .post('/v1/auth/login')
      .send({ email: body.email, password: 'nova-senha-456' })
      .expect(200);
  });

  describe('cliente móvel (X-Client-Type: mobile)', () => {
    const mobile = (req: request.Test) => req.set('X-Client-Type', 'mobile');

    const loginMobile = async () => {
      await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send(body)
        .expect(201);
      const res = await mobile(
        request(app.getHttpServer()).post('/v1/auth/login'),
      )
        .send({ email: body.email, password: body.password })
        .expect(200);
      return res.body as {
        user: { email: string };
        accessToken: string;
        refreshToken: string;
      };
    };

    it('login devolve os tokens no corpo e não define cookies', async () => {
      const session = await loginMobile();

      expect(session.user).toMatchObject({ email: body.email });
      expect(session.accessToken).toEqual(expect.any(String));
      expect(session.refreshToken).toEqual(expect.any(String));
      expect(session.user).not.toHaveProperty('passwordHash');

      const res = await mobile(
        request(app.getHttpServer()).post('/v1/auth/login'),
      ).send({ email: body.email, password: body.password });
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('sem o cabeçalho, o login continua a usar só cookies', async () => {
      await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send(body)
        .expect(201);
      const res = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: body.email, password: body.password })
        .expect(200);

      expect(res.body).not.toHaveProperty('accessToken');
      expect(res.body).not.toHaveProperty('refreshToken');
      expect(res.headers['set-cookie']).toBeDefined();
    });

    it('o access token em Bearer dá acesso às rotas protegidas', async () => {
      const { accessToken } = await loginMobile();

      await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', 'Bearer lixo')
        .expect(401);
    });

    it('refresh por corpo roda o refresh token e invalida o anterior', async () => {
      const { refreshToken } = await loginMobile();

      const res = await mobile(
        request(app.getHttpServer()).post('/v1/auth/refresh'),
      )
        .send({ refreshToken })
        .expect(200);
      expect(res.body.refreshToken).not.toBe(refreshToken);
      expect(res.headers['set-cookie']).toBeUndefined();
      await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${res.body.accessToken}`)
        .expect(200);

      await mobile(request(app.getHttpServer()).post('/v1/auth/refresh'))
        .send({ refreshToken })
        .expect(401);
    });

    it('refresh sem token no corpo é recusado, mesmo com o cookie', async () => {
      const { refreshToken } = await loginMobile();

      await mobile(request(app.getHttpServer()).post('/v1/auth/refresh'))
        .set('Cookie', `refresh_token=${refreshToken}`)
        .expect(401);
    });

    it('logout por corpo revoga o refresh token', async () => {
      const { refreshToken } = await loginMobile();

      await mobile(request(app.getHttpServer()).post('/v1/auth/logout'))
        .send({ refreshToken })
        .expect(204);
      await mobile(request(app.getHttpServer()).post('/v1/auth/refresh'))
        .send({ refreshToken })
        .expect(401);
    });
  });

  it('não expõe rotas sem versão', () =>
    request(app.getHttpServer()).get('/auth/me').expect(404));

  describe('sessão com access e refresh token', () => {
    const cookiesOf = (res: request.Response): string[] =>
      res.headers['set-cookie'] as unknown as string[];
    const find = (cookies: string[], name: string): string =>
      cookies.find((c) => c.startsWith(`${name}=`))!;
    const valueOf = (cookie: string): string =>
      cookie.split(';')[0].split('=')[1];

    const loginAgent = async () => {
      const http = request.agent(app.getHttpServer());
      await http.post('/v1/auth/register').send(body).expect(201);
      const res = await http
        .post('/v1/auth/login')
        .send({ email: body.email, password: body.password })
        .expect(200);
      return { http, cookies: cookiesOf(res) };
    };

    it('login define access (15 min) e refresh (30 dias, só em /v1/auth)', async () => {
      const { cookies } = await loginAgent();
      const access = find(cookies, 'access_token');
      const refresh = find(cookies, 'refresh_token');

      expect(access).toMatch(/Max-Age=900(;|$)/);
      expect(access).toMatch(/Path=\/(;|$)/);
      expect(access).toMatch(/HttpOnly/i);
      expect(refresh).toMatch(/Max-Age=2592000(;|$)/);
      expect(refresh).toMatch(/Path=\/v1\/auth(;|$)/);
      expect(refresh).toMatch(/HttpOnly/i);
      expect(refresh).toMatch(/SameSite=Strict/i);
    });

    it('refresh emite novos cookies e invalida o refresh anterior', async () => {
      const { http, cookies } = await loginAgent();
      const oldRefresh = valueOf(find(cookies, 'refresh_token'));

      const res = await http.post('/v1/auth/refresh').expect(204);
      const next = cookiesOf(res);
      expect(valueOf(find(next, 'refresh_token'))).not.toBe(oldRefresh);
      expect(find(next, 'access_token')).toBeDefined();
      await http.get('/v1/auth/me').expect(200);

      await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .set('Cookie', `refresh_token=${oldRefresh}`)
        .expect(401);
    });

    it('reutilizar um refresh token revoga também o novo', async () => {
      const { http, cookies } = await loginAgent();
      const stolen = valueOf(find(cookies, 'refresh_token'));
      await http.post('/v1/auth/refresh').expect(204);

      await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .set('Cookie', `refresh_token=${stolen}`)
        .expect(401);
      await http.post('/v1/auth/refresh').expect(401);
    });

    it('refresh sem cookie devolve 401', () =>
      request(app.getHttpServer()).post('/v1/auth/refresh').expect(401));

    it('depois de 15 minutos o access expira e o refresh restaura a sessão', async () => {
      const { http } = await loginAgent();
      await http.get('/v1/auth/me').expect(200);

      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 16 * 60 * 1000 });
      await http.get('/v1/auth/me').expect(401);
      await http.post('/v1/auth/refresh').expect(204);
      await http.get('/v1/auth/me').expect(200);
    });

    it('depois de 30 dias o refresh deixa de funcionar', async () => {
      const { http } = await loginAgent();
      vi.useFakeTimers({
        toFake: ['Date'],
        now: Date.now() + 31 * 24 * 60 * 60 * 1000,
      });
      await http.post('/v1/auth/refresh').expect(401);
    });

    it('logout revoga o refresh e limpa os dois cookies', async () => {
      const { http, cookies } = await loginAgent();
      const refresh = valueOf(find(cookies, 'refresh_token'));

      const res = await http.post('/v1/auth/logout').expect(204);
      expect(find(cookiesOf(res), 'access_token')).toMatch(
        /Expires=Thu, 01 Jan 1970/,
      );
      expect(find(cookiesOf(res), 'refresh_token')).toMatch(
        /Expires=Thu, 01 Jan 1970/,
      );

      await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .set('Cookie', `refresh_token=${refresh}`)
        .expect(401);
    });

    it('redefinir a senha termina as sessões abertas', async () => {
      const { cookies } = await loginAgent();
      const refresh = valueOf(find(cookies, 'refresh_token'));

      await request(app.getHttpServer())
        .post('/v1/auth/forgot-password')
        .send({ email: body.email })
        .expect(202);
      const token = new URL(mail.sent[0].resetUrl).searchParams.get('token');
      await request(app.getHttpServer())
        .post('/v1/auth/reset-password')
        .send({ token, password: 'nova-senha-456' })
        .expect(204);

      await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .set('Cookie', `refresh_token=${refresh}`)
        .expect(401);
    });

    it('rejeita access token forjado', () =>
      request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Cookie', 'access_token=abc.def.ghi')
        .expect(401));
  });

  describe('registo e NIF', () => {
    const provider = {
      fullName: 'Paulo Barbeiro',
      nif: '123456789',
      email: 'paulo@exemplo.com',
      password: 'senha-forte-123',
      role: 'PROVIDER',
    };
    const register = (payload: object) =>
      request(app.getHttpServer()).post('/v1/auth/register').send(payload);

    it('o cliente regista-se só com nome, e-mail e senha e fica sem NIF', async () => {
      const res = await register(body).expect(201);
      expect(res.body).toMatchObject({
        email: body.email,
        role: 'CLIENT',
        nif: null,
      });
    });

    it('vários clientes sem NIF não colidem entre si', async () => {
      await register(body).expect(201);
      await register({ ...body, email: 'outra@exemplo.com' }).expect(201);
    });

    it('um cliente com NIF é rejeitado', async () => {
      const res = await register({ ...body, nif: '123456789' }).expect(400);
      expect(res.body.message).toBe('Clientes não têm NIF');
    });

    it('o prestador regista-se com NIF', async () => {
      const res = await register(provider).expect(201);
      expect(res.body).toMatchObject({ role: 'PROVIDER', nif: '123456789' });
    });

    it('um prestador sem NIF é rejeitado', async () => {
      const { nif: _omit, ...withoutNif } = provider;
      const res = await register(withoutNif).expect(400);
      expect(res.body.message).toBe('O NIF é obrigatório para prestadores');
    });

    it('um NIF com formato inválido é rejeitado', async () => {
      await register({ ...provider, nif: '123' }).expect(400);
      await register({ ...provider, nif: '' }).expect(400);
    });

    it('NIF duplicado entre prestadores devolve 409, e e-mail duplicado também', async () => {
      await register(provider).expect(201);
      await register({ ...provider, email: 'outro@exemplo.com' }).expect(409);
      await register({ ...provider, nif: '987654321' }).expect(409);
    });

    it('o cliente entra e vê o perfil sem NIF', async () => {
      const http = request.agent(app.getHttpServer());
      await http.post('/v1/auth/register').send(body).expect(201);
      await http
        .post('/v1/auth/login')
        .send({ email: body.email, password: body.password })
        .expect(200);
      expect((await http.get('/v1/auth/me').expect(200)).body.nif).toBeNull();
    });
  });
});
