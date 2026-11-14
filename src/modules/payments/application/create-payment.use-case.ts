import { Injectable } from '@nestjs/common';
import type { PaymentEntity, PaymentMethod } from '../domain/payment.entity.js';
import {
  type ChargeResult,
  PaymentGateway,
  type SimulationScenario,
} from '../domain/payment-gateway.js';
import { PaymentRepository } from '../domain/payment.repository.js';
import { IdempotencyKeyReusedError } from '../domain/payments.errors.js';

export interface CreatePaymentInput {
  amountCents: number;
  method: PaymentMethod;
  idempotencyKey?: string;
  simulation?: SimulationScenario;
}

export interface CreatePaymentResult {
  payment: PaymentEntity;
  /** true quando a Idempotency-Key já tinha sido usada e devolvemos o resultado anterior. */
  replayed: boolean;
}

@Injectable()
export class CreatePayment {
  constructor(
    private readonly payments: PaymentRepository,
    private readonly gateway: PaymentGateway,
  ) {}

  async execute(
    userId: string,
    input: CreatePaymentInput,
  ): Promise<CreatePaymentResult> {
    const key = input.idempotencyKey ?? null;

    if (key) {
      const existing = await this.payments.findByIdempotencyKey(userId, key);
      if (existing) return this.replay(existing, input);
    }

    const { payment, created } = await this.payments.create({
      userId,
      amountCents: input.amountCents,
      method: input.method,
      idempotencyKey: key,
    });
    // Pedido simultâneo com a mesma chave: o outro é que vai processar.
    if (!created) return this.replay(payment, input);

    return { payment: await this.process(payment, input), replayed: false };
  }

  private replay(
    existing: PaymentEntity,
    input: CreatePaymentInput,
  ): CreatePaymentResult {
    if (
      existing.amountCents !== input.amountCents ||
      existing.method !== input.method
    ) {
      throw new IdempotencyKeyReusedError();
    }
    return { payment: existing, replayed: true };
  }

  private async process(
    payment: PaymentEntity,
    input: CreatePaymentInput,
  ): Promise<PaymentEntity> {
    let result: ChargeResult;
    try {
      result = await this.gateway.charge({
        paymentId: payment.id,
        amountCents: payment.amountCents,
        method: payment.method,
        simulation: input.simulation,
      });
    } catch {
      result = { status: 'error', reason: 'GATEWAY_UNAVAILABLE' };
    }

    const now = new Date();
    if (result.status === 'approved') {
      return (await this.payments.settle(payment.id, result.reference, now))
        .payment;
    }
    return this.payments.fail(payment.id, result.reason, now);
  }
}
