import type { PaymentMethod } from './payment.entity.js';

/**
 * Resultado que o simulador devolve. Só é considerado por gateways simulados;
 * um gateway real ignora-o.
 */
export const SimulationScenario = {
  SUCCESS: 'SUCCESS',
  DECLINED: 'DECLINED',
  GATEWAY_ERROR: 'GATEWAY_ERROR',
} as const;
export type SimulationScenario =
  (typeof SimulationScenario)[keyof typeof SimulationScenario];

export interface ChargeRequest {
  paymentId: string;
  amountCents: number;
  method: PaymentMethod;
  simulation?: SimulationScenario;
}

export type ChargeResult =
  | { status: 'approved'; reference: string }
  | { status: 'declined'; reason: string }
  | { status: 'error'; reason: string };

/**
 * Porta para o processador de pagamentos. Hoje há só a implementação
 * simulada; para cobrar a sério troca-se por um gateway real (Multicaixa,
 * Stripe, ...) sem mexer nas regras de negócio.
 */
export abstract class PaymentGateway {
  abstract charge(request: ChargeRequest): Promise<ChargeResult>;
}
