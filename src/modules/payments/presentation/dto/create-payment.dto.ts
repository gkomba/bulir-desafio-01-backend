import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { PaymentMethod } from '../../domain/payment.entity.js';
import { SimulationScenario } from '../../domain/payment-gateway.js';

export class CreatePaymentDto {
  /** Valor a carregar, em cêntimos (inteiro). */
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  amountCents: number;

  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  /**
   * Só o simulador de pagamentos lê isto: escolhe o resultado, para testar
   * falhas. Um gateway real ignora-o. Por defeito, aprova.
   */
  @IsOptional()
  @IsEnum(SimulationScenario)
  testScenario?: SimulationScenario;
}
