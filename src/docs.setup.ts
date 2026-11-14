import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import helmet from 'helmet';
import { ACCESS_COOKIE_NAME } from './modules/auth/presentation/auth.constants.js';

export const DOCS_PATH = '/docs';

/**
 * Deve ser chamado depois de configureApp (para o documento incluir o prefixo
 * de versão) e antes do helmet global: a página do Scalar carrega scripts
 * externos e por isso não pode herdar a CSP restrita.
 */
export function setupDocs(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Bulir - API de Reservas')
    .setDescription(
      'Autenticação por cookies http-only: `access_token` (15 minutos) e `refresh_token` (30 dias, rota /v1/auth/refresh), definidos no login. Moeda: Kwanza (AOA). Os valores monetários (`priceCents`, `balanceCents`, `amountCents`) são inteiros em cêntimos de Kwanza: 100 = 1,00 Kz.',
    )
    .setVersion('1.0')
    .addCookieAuth(ACCESS_COOKIE_NAME)
    .build();

  const document = SwaggerModule.createDocument(app, config);
  app.use(
    DOCS_PATH,
    helmet({ contentSecurityPolicy: false }),
    apiReference({ content: document }),
  );
}
