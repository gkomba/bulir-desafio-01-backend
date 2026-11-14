import { Injectable } from '@nestjs/common';
import { type JwtModuleOptions, JwtService } from '@nestjs/jwt';
import type { Role } from '../../users/domain/role.enum.js';
import { AccessTokenService } from '../domain/access-token.service.js';
import type { AuthUser } from '../domain/auth-user.js';
import { ACCESS_TOKEN_TTL_MS } from '../domain/session.policy.js';

export const accessTokenSignOptions: NonNullable<
  JwtModuleOptions['signOptions']
> = { expiresIn: ACCESS_TOKEN_TTL_MS / 1000 };

interface JwtPayload {
  sub: string;
  role: Role;
}

@Injectable()
export class JwtAccessTokenService extends AccessTokenService {
  constructor(private readonly jwt: JwtService) {
    super();
  }

  sign(user: AuthUser): Promise<string> {
    const payload: JwtPayload = { sub: user.id, role: user.role };
    return this.jwt.signAsync(payload);
  }

  async verify(token: string): Promise<AuthUser | null> {
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token);
      return { id: payload.sub, role: payload.role };
    } catch {
      return null;
    }
  }
}
