import { randomUUID } from 'node:crypto';
import { MAX_BALANCE_CENTS } from '../../users/domain/user.repository.js';
import type { InMemoryUserRepository } from '../../users/testing/in-memory-user.repository.js';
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

export class InMemoryPaymentRepository extends PaymentRepository {
  readonly items: PaymentEntity[] = [];

  constructor(private readonly users: InMemoryUserRepository) {
    super();
  }

  async findById(id: string): Promise<PaymentEntity | null> {
    return this.items.find((p) => p.id === id) ?? null;
  }

  async findByIdempotencyKey(
    userId: string,
    key: string,
  ): Promise<PaymentEntity | null> {
    return (
      this.items.find((p) => p.userId === userId && p.idempotencyKey === key) ??
      null
    );
  }

  async list({
    userId,
    status,
    page,
    pageSize,
  }: ListPaymentsQuery): Promise<PaymentPage> {
    // Mais recentes primeiro: ordem de inserção invertida.
    const all = [...this.items]
      .reverse()
      .filter((p) => p.userId === userId && (!status || p.status === status));
    const start = (page - 1) * pageSize;
    return {
      items: all.slice(start, start + pageSize),
      total: all.length,
      page,
      pageSize,
    };
  }

  async create(
    data: NewPayment,
  ): Promise<{ payment: PaymentEntity; created: boolean }> {
    if (data.idempotencyKey) {
      const existing = await this.findByIdempotencyKey(
        data.userId,
        data.idempotencyKey,
      );
      if (existing) return { payment: existing, created: false };
    }
    const now = new Date();
    const payment: PaymentEntity = {
      id: randomUUID(),
      ...data,
      status: 'PENDING',
      failureReason: null,
      gatewayReference: null,
      settledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.items.push(payment);
    return { payment, created: true };
  }

  async settle(
    id: string,
    gatewayReference: string,
    now: Date,
  ): Promise<SettleResult> {
    const payment = this.items.find((p) => p.id === id)!;
    if (payment.status !== 'PENDING') return { status: 'not_pending', payment };

    const balance = await this.users.balanceOf(payment.userId);
    if (balance > MAX_BALANCE_CENTS - payment.amountCents) {
      payment.status = 'FAILED';
      payment.failureReason = BALANCE_LIMIT_EXCEEDED;
      return { status: 'failed', payment };
    }
    await this.users.adjustBalance(payment.userId, payment.amountCents);
    payment.status = 'SUCCEEDED';
    payment.gatewayReference = gatewayReference;
    payment.settledAt = now;
    return { status: 'settled', payment };
  }

  async fail(id: string, reason: string, now: Date): Promise<PaymentEntity> {
    const payment = this.items.find((p) => p.id === id)!;
    if (payment.status === 'PENDING') {
      payment.status = 'FAILED';
      payment.failureReason = reason;
      payment.settledAt = now;
    }
    return payment;
  }
}
