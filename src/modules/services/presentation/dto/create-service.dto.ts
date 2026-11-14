import { Transform } from 'class-transformer';
import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateServiceDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  @Transform(trim)
  name: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  @Transform(trim)
  description: string;

  /** Preço em cêntimos (inteiro). */
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  priceCents: number;
}
