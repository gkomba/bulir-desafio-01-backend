import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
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

  beforeEach(async () => {
    process.env.JWT_SECRET = 'e2e-secret';
    process.env.DATABASE_URL = 'postgresql://unused';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UserRepository)
      .useValue(new InMemoryUserRepository())
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('bloqueia rota protegida sem cookie', () =>
    request(app.getHttpServer()).get('/auth/me').expect(401));

  it('valida o corpo do registo', () =>
    request(app.getHttpServer())
      .post('/auth/register')
      .send({ ...body, email: 'invalido', extra: 1 })
      .expect(400));

  it('regista, faz login com cookie http-only e lê /auth/me via @User', async () => {
    const http = request.agent(app.getHttpServer());

    await http.post('/auth/register').send(body).expect(201);
    const login = await http
      .post('/auth/login')
      .send({ email: body.email, password: body.password })
      .expect(200);

    const cookie = (login.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/access_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(login.body).not.toHaveProperty('passwordHash');

    const me = await http.get('/auth/me').expect(200);
    expect(me.body).toMatchObject({ email: body.email, role: 'CLIENT' });

    await http.post('/auth/logout').expect(204);
    await http.get('/auth/me').expect(401);
  });
});
