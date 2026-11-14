import {
  Controller,
  Get,
  HttpStatus,
  Res,
  VERSION_NEUTRAL,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../../auth/presentation/decorators/public.decorator.js';
import {
  CheckHealth,
  type HealthReport,
} from '../application/check-health.use-case.js';

@ApiTags('health')
// Sem o prefixo /v1: é para a infraestrutura (Docker, balanceadores), não para clientes.
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly checkHealth: CheckHealth) {}

  @ApiOperation({
    summary: 'Estado da API e da base de dados',
    description:
      '200 se a API e a base de dados respondem, 503 se a base de dados está em baixo. Público e sem limite de pedidos.',
  })
  @Public()
  @SkipThrottle()
  @Get()
  async check(
    @Res({ passthrough: true }) res: Response,
  ): Promise<HealthReport> {
    const report = await this.checkHealth.execute();
    if (report.status === 'error') res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return report;
  }
}
