import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseFilters,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ACCESS_COOKIE_NAME } from '../../auth/presentation/auth.constants.js';
import { Roles } from '../../auth/presentation/decorators/roles.decorator.js';
import { User } from '../../auth/presentation/decorators/user.decorator.js';
import { Deposit } from '../application/deposit.use-case.js';
import { Role } from '../domain/role.enum.js';
import { DepositDto } from './dto/deposit.dto.js';
import { UsersExceptionFilter } from './users-exception.filter.js';

@ApiTags('users')
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@UseFilters(UsersExceptionFilter)
@Controller('users')
export class UsersController {
  constructor(private readonly deposit: Deposit) {}

  @ApiOperation({
    summary: 'Credita saldo ao cliente autenticado (apenas para testes)',
    description:
      'O desafio não define como o cliente obtém saldo; este endpoint simula um carregamento.',
  })
  @Roles(Role.CLIENT)
  @HttpCode(HttpStatus.OK)
  @Post('me/deposit')
  execute(
    @User('id') userId: string,
    @Body() dto: DepositDto,
  ): Promise<{ balanceCents: number }> {
    return this.deposit.execute(userId, dto.amountCents);
  }
}
