import { Injectable } from '@nestjs/common';
import {
  type ListPaymentsQuery,
  type PaymentPage,
  PaymentRepository,
} from '../domain/payment.repository.js';

@Injectable()
export class ListPayments {
  constructor(private readonly payments: PaymentRepository) {}

  execute(query: ListPaymentsQuery): Promise<PaymentPage> {
    return this.payments.list(query);
  }
}
