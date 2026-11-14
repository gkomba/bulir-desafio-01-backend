import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { FakeMailService } from '../src/mail/fake-mail.service.js';
import { MailService } from '../src/mail/mail.service.js';
import { InMemoryPasswordResetRepository } from '../src/auth/password-reset/in-memory-password-reset.repository.js';
import { PasswordResetRepository } from '../src/auth/password-reset/password-reset.repository.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { InMemoryUserRepository } from '../src/users/in-memory-user.repository.js';
import { UserRepository } from '../src/users/user.repository.js';

const body = {
  fullName: 'Ana Silva',
  nif: '123456789',
  email: 'ana@exemplo.com',
  password: 'senha-forte-123',
  role: 'CLIENT',
};

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let mail: FakeMailService;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'e2e-secret';
    process.env.DATABASE_URL = 'postgresql://unused';
    process.env.FRONTEND_URL = 'http://front.test';
    process.env.RESEND_API_KEY = 're_unused';
    const users = new InMemoryUserRepository();
    mail = new FakeMailService();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UserRepository)
      .useValue(users)
      .overrideProvider(PasswordResetRepository)
      .useValue(new InMemoryPasswordResetRepository(users))
      .overrideProvider(MailService)
      .useValue(mail)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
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
});
