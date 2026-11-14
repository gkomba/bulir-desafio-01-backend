import { Module } from '@nestjs/common';
import { CreatePayment } from './application/create-payment.use-case.js';
import { GetPayment } from './application/get-payment.use-case.js';
import { ListPayments } from './application/list-payments.use-case.js';
import { PaymentGateway } from './domain/payment-gateway.js';
import { PaymentRepository } from './domain/payment.repository.js';
import { PrismaPaymentRepository } from './infrastructure/prisma-payment.repository.js';
import { SimulatedPaymentGateway } from './infrastructure/simulated-payment-gateway.js';
import { PaymentsController } from './presentation/payments.controller.js';

@Module({
  controllers: [PaymentsController],
  providers: [
    CreatePayment,
    GetPayment,
    ListPayments,
    { provide: PaymentRepository, useClass: PrismaPaymentRepository },
    // Para cobrar a sério, trocar apenas esta implementação.
    { provide: PaymentGateway, useClass: SimulatedPaymentGateway },
  ],
})
export class PaymentsModule {}
