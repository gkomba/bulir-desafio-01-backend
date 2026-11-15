import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import { corsOptions, parseCorsOrigins } from './shared/http/cors.js';

export function configureApp(app: INestApplication): void {
  // CORS só para as origens configuradas: `CORS_ORIGINS` ou, sem ela, a do `FRONTEND_URL`.
  // Sem nenhuma, o CORS fica desligado e só clientes que não são navegadores chegam à API.
  const config = app.get(ConfigService);
  const origins = parseCorsOrigins(
    config.get<string>('CORS_ORIGINS') ?? config.get<string>('FRONTEND_URL'),
  );
  if (origins.length > 0) app.enableCors(corsOptions(origins));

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
