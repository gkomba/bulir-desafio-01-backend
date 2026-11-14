import { IsInt, Max, Min } from 'class-validator';

export class DepositDto {
  /** Valor a creditar, em cêntimos (inteiro). */
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  amountCents: number;
}
