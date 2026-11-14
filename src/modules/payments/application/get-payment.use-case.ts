import { Injectable } from '@nestjs/common';
import type { PaymentEntity } from '../domain/payment.entity.js';
import { PaymentRepository } from '../domain/payment.repository.js';
import { PaymentNotFoundError } from '../domain/payments.errors.js';

@Injectable()
export class GetPayment {
  constructor(private readonly payments: PaymentRepository) {}

  async execute(userId: string, paymentId: string): Promise<PaymentEntity> {
    const payment = await this.payments.findById(paymentId);
    // 404 também para pagamentos de outros, para não revelar que existem.
    if (!payment || payment.userId !== userId) throw new PaymentNotFoundError();
    return payment;
  }
}
