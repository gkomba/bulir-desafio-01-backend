import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseFilters,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ACCESS_COOKIE_NAME } from '../../auth/presentation/auth.constants.js';
import { Roles } from '../../auth/presentation/decorators/roles.decorator.js';
import { User } from '../../auth/presentation/decorators/user.decorator.js';
import { Role } from '../../users/domain/role.enum.js';
import { CreatePayment } from '../application/create-payment.use-case.js';
import { GetPayment } from '../application/get-payment.use-case.js';
import { ListPayments } from '../application/list-payments.use-case.js';
import type { PaymentEntity } from '../domain/payment.entity.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { ListPaymentsQueryDto } from './dto/list-payments.query.js';
import { PaymentsExceptionFilter } from './payments-exception.filter.js';
import { type PaymentResponse, toPaymentResponse } from './payment.response.js';

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{1,64}$/;

/** Código HTTP de um pagamento: criado, recusado ou ainda em curso. */
function statusFor(payment: PaymentEntity, replayed: boolean): HttpStatus {
  if (payment.status === 'FAILED') return HttpStatus.PAYMENT_REQUIRED;
  if (payment.status === 'PENDING') return HttpStatus.ACCEPTED;
  return replayed ? HttpStatus.OK : HttpStatus.CREATED;
}

@ApiTags('payments')
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@UseFilters(PaymentsExceptionFilter)
@Roles(Role.CLIENT)
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly createPayment: CreatePayment,
    private readonly getPayment: GetPayment,
    private readonly listPayments: ListPayments,
  ) {}

  @ApiOperation({
    summary: 'Carrega saldo com um pagamento simulado',
    description:
      'Não cobra nada a ninguém: o simulador responde e, se aprovar, o saldo é creditado. 201 aprovado, 402 recusado (o corpo traz o pagamento com `status: FAILED`). Com `Idempotency-Key`, repetir o pedido devolve o mesmo pagamento sem creditar duas vezes.',
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  async create(
    @User('id') userId: string,
    @Body() dto: CreatePaymentDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PaymentResponse> {
    if (idempotencyKey !== undefined && !IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new BadRequestException(
        'Idempotency-Key deve ter 1 a 64 caracteres: letras, números, "_" ou "-"',
      );
    }
    const { payment, replayed } = await this.createPayment.execute(userId, {
      amountCents: dto.amountCents,
      method: dto.method,
      idempotencyKey,
      simulation: dto.testScenario,
    });
    res.status(statusFor(payment, replayed));
    if (replayed) res.setHeader('Idempotent-Replayed', 'true');
    return toPaymentResponse(payment);
  }

  @Get()
  async list(@User('id') userId: string, @Query() query: ListPaymentsQueryDto) {
    const page = await this.listPayments.execute({
      userId,
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
    });
    return { ...page, items: page.items.map(toPaymentResponse) };
  }

  @Get(':id')
  async get(
    @User('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentResponse> {
    return toPaymentResponse(await this.getPayment.execute(userId, id));
  }
}
