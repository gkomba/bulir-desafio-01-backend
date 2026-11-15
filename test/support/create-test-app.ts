import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { MailSender } from '../../src/modules/auth/domain/mail-sender.js';
import { PasswordResetRepository } from '../../src/modules/auth/domain/password-reset.repository.js';
import { RefreshTokenRepository } from '../../src/modules/auth/domain/refresh-token.repository.js';
import { FakeMailSender } from '../../src/modules/auth/testing/fake-mail-sender.js';
import { InMemoryPasswordResetRepository } from '../../src/modules/auth/testing/in-memory-password-reset.repository.js';
import { InMemoryRefreshTokenRepository } from '../../src/modules/auth/testing/in-memory-refresh-token.repository.js';
import { BookingRepository } from '../../src/modules/bookings/domain/booking.repository.js';
import { InMemoryBookingRepository } from '../../src/modules/bookings/testing/in-memory-booking.repository.js';
import { DatabasePing } from '../../src/modules/health/domain/database-ping.js';
import { FakeDatabasePing } from '../../src/modules/health/testing/fake-database-ping.js';
import { PaymentRepository } from '../../src/modules/payments/domain/payment.repository.js';
import { InMemoryPaymentRepository } from '../../src/modules/payments/testing/in-memory-payment.repository.js';
import { ServiceRepository } from '../../src/modules/services/domain/service.repository.js';
import { InMemoryServiceRepository } from '../../src/modules/services/testing/in-memory-service.repository.js';
import { UserRepository } from '../../src/modules/users/domain/user.repository.js';
import { InMemoryUserRepository } from '../../src/modules/users/testing/in-memory-user.repository.js';
import { PrismaService } from '../../src/shared/database/prisma.service.js';

export interface TestApp {
  app: INestApplication<App>;
  mail: FakeMailSender;
  database: FakeDatabasePing;
  /** Permite pôr o saldo de um utilizador num valor exato (por exemplo, perto do teto). */
  users: InMemoryUserRepository;
}

/** Sobe a aplicação inteira com repositórios em memória, sem base de dados. */
export async function createTestApp(): Promise<TestApp> {
  process.env.JWT_SECRET = 'e2e-secret';
  process.env.DATABASE_URL = 'postgresql://unused';
  process.env.FRONTEND_URL = 'http://front.test';
  process.env.RESEND_API_KEY = 're_unused';
  // Um Cloudinary de mentira: as assinaturas e os endereços verificam-se de verdade, sem rede.
  process.env.CLOUDINARY_CLOUD_NAME ??= 'nuvem-teste';
  process.env.CLOUDINARY_API_KEY ??= 'chave-teste';
  process.env.CLOUDINARY_API_SECRET ??= 'segredo-teste';

  const users = new InMemoryUserRepository();
  const mail = new FakeMailSender();
  const database = new FakeDatabasePing();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(UserRepository)
    .useValue(users)
    .overrideProvider(PasswordResetRepository)
    .useValue(new InMemoryPasswordResetRepository(users))
    .overrideProvider(RefreshTokenRepository)
    .useValue(new InMemoryRefreshTokenRepository())
    .overrideProvider(BookingRepository)
    .useValue(new InMemoryBookingRepository(users))
    .overrideProvider(PaymentRepository)
    .useValue(new InMemoryPaymentRepository(users))
    .overrideProvider(ServiceRepository)
    .useValue(new InMemoryServiceRepository())
    .overrideProvider(DatabasePing)
    .useValue(database)
    .overrideProvider(MailSender)
    .useValue(mail)
    .compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>();
  configureApp(app);
  await app.init();
  return { app, mail, database, users };
}

let counter = 0;

/** Regista e autentica um utilizador novo; o agente fica com os cookies. */
export async function signUp(
  app: INestApplication<App>,
  role: 'CLIENT' | 'PROVIDER',
) {
  counter += 1;
  const credentials = {
    email: `user${counter}@exemplo.com`,
    password: 'senha-forte-123',
  };
  const http = request.agent(app.getHttpServer());
  const registered = await http
    .post('/v1/auth/register')
    .send({
      fullName: `Utilizador ${counter}`,
      // Só os prestadores têm NIF.
      ...(role === 'PROVIDER' && { nif: String(100000000 + counter) }),
      role,
      ...credentials,
    })
    .expect(201);
  await http.post('/v1/auth/login').send(credentials).expect(200);
  return { http, id: registered.body.id as string };
}

/** Carrega saldo a um cliente através do simulador de pagamentos. */
export async function topUp(
  client: { http: ReturnType<typeof request.agent> },
  amountCents: number,
) {
  await client.http
    .post('/v1/payments')
    .send({ amountCents, method: 'CARD' })
    .expect(201);
}
