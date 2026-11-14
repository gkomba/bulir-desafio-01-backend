import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { setupDocs } from './docs.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  setupDocs(app);
  app.use(helmet());
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
