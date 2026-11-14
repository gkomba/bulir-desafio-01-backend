import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { MAX_BALANCE_CENTS } from '../../users/domain/user.repository.js';
import {
  BALANCE_LIMIT_EXCEEDED,
  type NewPayment,
  type PaymentEntity,
} from '../domain/payment.entity.js';
import {
  type ListPaymentsQuery,
  type PaymentPage,
  PaymentRepository,
  type SettleResult,
} from '../domain/payment.repository.js';

@Injectable()
export class PrismaPaymentRepository extends PaymentRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  findById(id: string): Promise<PaymentEntity | null> {
    return this.prisma.payment.findUnique({ where: { id } });
  }

  findByIdempotencyKey(
    userId: string,
    key: string,
  ): Promise<PaymentEntity | null> {
    return this.prisma.payment.findFirst({
      where: { userId, idempotencyKey: key },
    });
  }

  async list({
    userId,
    status,
    page,
    pageSize,
  }: ListPaymentsQuery): Promise<PaymentPage> {
    const where = { userId, ...(status && { status }) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.payment.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async create(
    data: NewPayment,
  ): Promise<{ payment: PaymentEntity; created: boolean }> {
    try {
      return {
        payment: await this.prisma.payment.create({ data }),
        created: true,
      };
    } catch (error) {
      const duplicate =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        data.idempotencyKey;
      if (!duplicate) throw error;
      // Outro pedido com a mesma chave ganhou a corrida.
      const payment = await this.prisma.payment.findFirstOrThrow({
        where: { userId: data.userId, idempotencyKey: data.idempotencyKey },
      });
      return { payment, created: false };
    }
  }

  settle(
    id: string,
    gatewayReference: string,
    now: Date,
  ): Promise<SettleResult> {
    return this.prisma.$transaction(async (tx) => {
      // Só um pedido consegue passar de PENDING para SUCCEEDED, por isso
      // o saldo nunca é creditado duas vezes pelo mesmo pagamento.
      const claimed = await tx.payment.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'SUCCEEDED', gatewayReference, settledAt: now },
      });
      const payment = await tx.payment.findUniqueOrThrow({ where: { id } });
      if (claimed.count === 0) return { status: 'not_pending', payment };

      // Crédito condicional ao teto: dois pagamentos simultâneos nunca o ultrapassam.
      const credited = await tx.user.updateMany({
        where: {
          id: payment.userId,
          balanceCents: { lte: MAX_BALANCE_CENTS - payment.amountCents },
        },
        data: { balanceCents: { increment: payment.amountCents } },
      });
      if (credited.count === 0) {
        const failed = await tx.payment.update({
          where: { id },
          data: {
            status: 'FAILED',
            failureReason: BALANCE_LIMIT_EXCEEDED,
            gatewayReference: null,
          },
        });
        return { status: 'failed', payment: failed };
      }
      return { status: 'settled', payment };
    });
  }

  async fail(id: string, reason: string, now: Date): Promise<PaymentEntity> {
    await this.prisma.payment.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: reason, settledAt: now },
    });
    return this.prisma.payment.findUniqueOrThrow({ where: { id } });
  }
}
