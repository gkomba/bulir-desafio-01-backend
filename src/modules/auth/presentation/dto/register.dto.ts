import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role } from '../../../users/domain/role.enum.js';

export class RegisterDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  fullName: string;

  /** Só para prestadores: obrigatório neles e não aceite em clientes. */
  @IsOptional()
  @Matches(/^[A-Za-z0-9]{9,14}$/, {
    message: 'nif deve ter entre 9 e 14 caracteres alfanuméricos',
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  nif?: string;

  @IsEmail()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @IsEnum(Role)
  role: Role;
}
