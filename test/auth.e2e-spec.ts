import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { MailSender } from '../src/modules/auth/domain/mail-sender.js';
import { PasswordResetRepository } from '../src/modules/auth/domain/password-reset.repository.js';
import { RefreshTokenRepository } from '../src/modules/auth/domain/refresh-token.repository.js';
import { FakeMailSender } from '../src/modules/auth/testing/fake-mail-sender.js';
import { InMemoryPasswordResetRepository } from '../src/modules/auth/testing/in-memory-password-reset.repository.js';
import { InMemoryRefreshTokenRepository } from '../src/modules/auth/testing/in-memory-refresh-token.repository.js';
import { UserRepository } from '../src/modules/users/domain/user.repository.js';
import { InMemoryUserRepository } from '../src/modules/users/testing/in-memory-user.repository.js';
import { PrismaService } from '../src/shared/database/prisma.service.js';

const body = {
  fullName: 'Ana Silva',
  nif: '123456789',
  email: 'ana@exemplo.com',
  password: 'senha-forte-123',
  role: 'CLIENT',
};

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let mail: FakeMailSender;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'e2e-secret';
    process.env.DATABASE_URL = 'postgresql://unused';
    process.env.FRONTEND_URL = 'http://front.test';
    process.env.RESEND_API_KEY = 're_unused';
    const users = new InMemoryUserRepository();
    mail = new FakeMailSender();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UserRepository)
      .useValue(users)
      .overrideProvider(PasswordResetRepository)
      .useValue(new InMemoryPasswordResetRepository(users))
      .overrideProvider(RefreshTokenRepository)
      .useValue(new InMemoryRefreshTokenRepository())
      .overrideProvider(MailSender)
      .useValue(mail)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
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
});
