import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidationArguments,
  registerDecorator,
} from 'class-validator';

/** Falha se este campo vier junto com o outro: o login é por e-mail ou por NIF, não por ambos. */
function IsExclusiveWith(other: keyof LoginDto) {
  return (target: object, propertyName: string): void =>
    registerDecorator({
      name: 'isExclusiveWith',
      target: target.constructor,
      propertyName,
      constraints: [other],
      validator: {
        validate: (_value: unknown, args: ValidationArguments): boolean =>
          (args.object as Record<string, unknown>)[other] === undefined,
        defaultMessage: (args: ValidationArguments): string =>
          `${args.property} e ${String(args.constraints[0])} não podem vir juntos`,
      },
    });
}

/** Entra-se com o e-mail ou com o NIF (só os prestadores têm NIF), e a senha. */
export class LoginDto {
  @ValidateIf((o: LoginDto) => o.nif === undefined || o.email !== undefined)
  @IsEmail()
  @IsExclusiveWith('nif')
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email?: string;

  @ValidateIf((o: LoginDto) => o.email === undefined || o.nif !== undefined)
  @Matches(/^[A-Za-z0-9]{9,14}$/, {
    message: 'nif deve ter entre 9 e 14 caracteres alfanuméricos',
  })
  @IsExclusiveWith('email')
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  nif?: string;

  @IsString()
  @MaxLength(72)
  password: string;
}
