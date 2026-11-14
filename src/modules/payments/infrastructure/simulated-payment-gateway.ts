import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type ChargeRequest,
  type ChargeResult,
  PaymentGateway,
  SimulationScenario,
} from '../domain/payment-gateway.js';

/**
 * Gateway de mentira: não cobra nada a ninguém. Aprova por defeito e, para
 * testar os caminhos de erro, obedece ao cenário pedido no pedido.
 */
@Injectable()
export class SimulatedPaymentGateway extends PaymentGateway {
  async charge(request: ChargeRequest): Promise<ChargeResult> {
    switch (request.simulation ?? SimulationScenario.SUCCESS) {
      case SimulationScenario.DECLINED:
        return { status: 'declined', reason: 'DECLINED_BY_ISSUER' };
      case SimulationScenario.GATEWAY_ERROR:
        return { status: 'error', reason: 'GATEWAY_UNAVAILABLE' };
      default:
        return {
          status: 'approved',
          reference: `SIM-${randomBytes(4).toString('hex').toUpperCase()}`,
        };
    }
  }
}
