import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import type { BookingEntity, NewBooking } from '../domain/booking.entity.js';
import {
  type BookingPage,
  BookingRepository,
  type ListBookingsQuery,
  type PlaceResult,
  type TransitionResult,
} from '../domain/booking.repository.js';

@Injectable()
export class PrismaBookingRepository extends BookingRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  findById(id: string): Promise<BookingEntity | null> {
    return this.prisma.booking.findUnique({ where: { id } });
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

  place(data: NewBooking): Promise<PlaceResult> {
    return this.prisma.$transaction(async (tx) => {
      // O débito é condicional ao saldo: dois pedidos simultâneos nunca
      // gastam o mesmo dinheiro, e o saldo nunca fica negativo.
      const debited = await tx.user.updateMany({
        where: { id: data.clientId, balanceCents: { gte: data.priceCents } },
        data: { balanceCents: { decrement: data.priceCents } },
      });
      if (debited.count === 0) return { status: 'insufficient_balance' };

      await tx.user.update({
        where: { id: data.providerId },
        data: { balanceCents: { increment: data.priceCents } },
      });
      const booking = await tx.booking.create({ data });
      return { status: 'placed', booking };
    });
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
