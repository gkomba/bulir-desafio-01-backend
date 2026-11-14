import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AccessTokenService } from '../../domain/access-token.service.js';
import type { AuthUser } from '../../domain/auth-user.js';
import { ACCESS_COOKIE_NAME } from '../auth.constants.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const token = request.cookies?.[ACCESS_COOKIE_NAME];
    if (typeof token !== 'string' || token === '') {
      throw new UnauthorizedException('Não autenticado');
    }

    const user = await this.accessTokens.verify(token);
    if (!user) throw new UnauthorizedException('Token inválido ou expirado');
    request.user = user;
    return true;
  }
}
