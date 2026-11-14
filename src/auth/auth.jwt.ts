import type { JwtModuleOptions } from '@nestjs/jwt';
import { ACCESS_TOKEN_TTL_MS } from './auth.constants.js';

export const accessTokenSignOptions: NonNullable<
  JwtModuleOptions['signOptions']
> = { expiresIn: ACCESS_TOKEN_TTL_MS / 1000 };
