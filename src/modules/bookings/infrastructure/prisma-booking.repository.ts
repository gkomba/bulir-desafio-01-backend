import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { MAX_BALANCE_CENTS } from '../../users/domain/user.repository.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import type { BookingEntity, NewBooking } from '../domain/booking.entity.js';
import {
  type BookingPage,
  BookingRepository,
  type ListBookingsQuery,
  type PlaceResult,
  type TransitionResult,
} from '../domain/booking.repository.js';

/** Faz rebentar a transação para desfazer o débito do cliente. */
class ProviderLimitSignal extends Error {}

@Injectable()
export class PrismaBookingRepository extends BookingRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  findById(id: string): Promise<BookingEntity | null> {
    return this.prisma.booking.findUnique({ where: { id } });
  }

  findByIdempotencyKey(
    clientId: string,
    key: string,
  ): Promise<BookingEntity | null> {
    return this.prisma.booking.findFirst({
      where: { clientId, idempotencyKey: key },
    });
  }

  async list({
    clientId,
    providerId,
    status,
    page,
    pageSize,
  }: ListBookingsQuery): Promise<BookingPage> {
    const where = {
      ...(clientId && { clientId }),
      ...(providerId && { providerId }),
      ...(status && { status }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.booking.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async place(data: NewBooking): Promise<PlaceResult> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        // O débito é condicional ao saldo: dois pedidos simultâneos nunca
        // gastam o mesmo dinheiro, e o saldo nunca fica negativo.
        const debited = await tx.user.updateMany({
          where: { id: data.clientId, balanceCents: { gte: data.priceCents } },
          data: { balanceCents: { decrement: data.priceCents } },
        });
        if (debited.count === 0) return { status: 'insufficient_balance' };

        // O crédito ao prestador é condicional ao teto de saldo. Se não couber,
        // a transação inteira é revertida, incluindo o débito ao cliente.
        const credited = await tx.user.updateMany({
          where: {
            id: data.providerId,
            balanceCents: { lte: MAX_BALANCE_CENTS - data.priceCents },
          },
          data: { balanceCents: { increment: data.priceCents } },
        });
        if (credited.count === 0) throw new ProviderLimitSignal();
        const booking = await tx.booking.create({ data });
        return { status: 'placed', booking };
      });
    } catch (error) {
      if (error instanceof ProviderLimitSignal) {
        return { status: 'provider_balance_limit' };
      }
      const duplicate =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        data.idempotencyKey;
      if (!duplicate) throw error;
      // Outro pedido com a mesma chave ganhou a corrida. A transação deste foi
      // revertida, por isso o débito e o crédito feitos acima já não existem.
      const booking = await this.prisma.booking.findFirstOrThrow({
        where: { clientId: data.clientId, idempotencyKey: data.idempotencyKey },
      });
      return { status: 'replayed', booking };
    }
  }

  cancel(id: string, now: Date): Promise<TransitionResult> {
    return this.prisma.$transaction(async (tx) => {
      // Só uma chamada consegue passar de CONFIRMED para CANCELLED,
      // por isso o valor nunca é devolvido duas vezes.
      const claimed = await tx.booking.updateMany({
        where: { id, status: 'CONFIRMED' },
        data: { status: 'CANCELLED', cancelledAt: now },
      });
      if (claimed.count === 0) return { status: 'not_active' };

      const booking = await tx.booking.findUniqueOrThrow({ where: { id } });
      const debited = await tx.user.updateMany({
        where: {
          id: booking.providerId,
          balanceCents: { gte: booking.priceCents },
        },
        data: { balanceCents: { decrement: booking.priceCents } },
      });
      if (debited.count === 0) {
        // Reverte a transação inteira: nunca devolvemos dinheiro que não existe.
        throw new Error(
          'Saldo do prestador insuficiente para devolver a reserva',
        );
      }
      await tx.user.update({
        where: { id: booking.clientId },
        data: { balanceCents: { increment: booking.priceCents } },
      });
      return { status: 'done', booking };
    });
  }

  complete(id: string, now: Date): Promise<TransitionResult> {
    return this.transition(id, { status: 'COMPLETED', completedAt: now });
  }

  reschedule(id: string, scheduledAt: Date): Promise<TransitionResult> {
    return this.transition(id, { scheduledAt });
  }

  private transition(
    id: string,
    data: Parameters<PrismaService['booking']['updateMany']>[0]['data'],
  ): Promise<TransitionResult> {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.booking.updateMany({
        where: { id, status: 'CONFIRMED' },
        data,
      });
      if (claimed.count === 0) return { status: 'not_active' };
      const booking = await tx.booking.findUniqueOrThrow({ where: { id } });
      return { status: 'done', booking };
    });
  }
}
