import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { corsOptions, parseCorsOrigins } from './shared/http/cors.js';
import { parseTrustProxy } from './shared/http/trust-proxy.js';

export function configureApp(app: INestApplication): void {
  // CORS só para as origens configuradas: `CORS_ORIGINS` ou, sem ela, a do `FRONTEND_URL`.
  // Sem nenhuma, o CORS fica desligado e só clientes que não são navegadores chegam à API.
  const config = app.get(ConfigService);
  // Uma `CORS_ORIGINS=` vazia (comum num .env) conta como ausente: usa-se o FRONTEND_URL.
  const explicit = config.get<string>('CORS_ORIGINS')?.trim();
  const origins = explicit
    ? parseCorsOrigins(explicit)
    : parseCorsOrigins(config.get<string>('FRONTEND_URL'), 'FRONTEND_URL');
  if (origins.length > 0) app.enableCors(corsOptions(origins));

  // Atrás de um proxy, o IP real (para o limite de pedidos) vem de X-Forwarded-For.
  const proxies = parseTrustProxy(config.get<string>('TRUST_PROXY'));
  if (proxies !== undefined) {
    (app as NestExpressApplication).set('trust proxy', proxies);
  }

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
