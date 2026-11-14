import { Module } from '@nestjs/common';
import { CheckHealth } from './application/check-health.use-case.js';
import { DatabasePing } from './domain/database-ping.js';
import { PrismaDatabasePing } from './infrastructure/prisma-database-ping.js';
import { HealthController } from './presentation/health.controller.js';

@Module({
  controllers: [HealthController],
  providers: [
    CheckHealth,
    { provide: DatabasePing, useClass: PrismaDatabasePing },
  ],
})
export class HealthModule {}
