import { IsOptional, IsString, MaxLength } from 'class-validator';

/** Só a app móvel envia o refresh token no corpo; a web usa o cookie. */
export class RefreshTokenDto {
  @IsOptional()
  @IsString()
  @MaxLength(512)
  refreshToken?: string;
}
