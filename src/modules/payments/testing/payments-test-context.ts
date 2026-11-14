import { Role } from '../../users/domain/role.enum.js';
import { InMemoryUserRepository } from '../../users/testing/in-memory-user.repository.js';
import { CreatePayment } from '../application/create-payment.use-case.js';
import { GetPayment } from '../application/get-payment.use-case.js';
import { ListPayments } from '../application/list-payments.use-case.js';
import {
  type ChargeRequest,
  type ChargeResult,
  PaymentGateway,
} from '../domain/payment-gateway.js';
import { SimulatedPaymentGateway } from '../infrastructure/simulated-payment-gateway.js';
import { InMemoryPaymentRepository } from './in-memory-payment.repository.js';

/** Gateway que falha de forma inesperada (rede em baixo, por exemplo). */
export class ThrowingGateway extends PaymentGateway {
  async charge(_request: ChargeRequest): Promise<ChargeResult> {
    throw new Error('ligação recusada');
  }
}

/** Monta os casos de uso com implementações em memória, sem Nest nem base de dados. */
export function createPaymentsContext(
  gateway: PaymentGateway = new SimulatedPaymentGateway(),
) {
  const users = new InMemoryUserRepository();
  const payments = new InMemoryPaymentRepository(users);

  let counter = 0;
  const newClient = async (balanceCents = 0) => {
    counter += 1;
    const user = await users.create({
      fullName: `Cliente ${counter}`,
      nif: String(100000000 + counter),
      email: `c${counter}@exemplo.com`,
      passwordHash: 'hash',
      role: Role.CLIENT,
    });
    await users.setBalance(user.id, balanceCents);
    return user;
  };

  return {
    users,
    payments,
    newClient,
    createPayment: new CreatePayment(payments, gateway),
    getPayment: new GetPayment(payments),
    listPayments: new ListPayments(payments),
  };
}

export type PaymentsContext = ReturnType<typeof createPaymentsContext>;
