import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ServiceCategory } from '../../domain/service-category.js';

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

  /** Opcional: sem categoria, o serviço fica em OTHER. */
  @IsOptional()
  @IsEnum(ServiceCategory)
  category?: ServiceCategory;

  /** Endereço de uma imagem já enviada para a plataforma. Opcional. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string | null;
}
