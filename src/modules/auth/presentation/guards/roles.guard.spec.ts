import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../../../users/domain/role.enum.js';
import { RolesGuard } from './roles.guard.js';

function contextWith(user: unknown): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  it('permite quando não há perfis exigidos', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(contextWith({ role: Role.CLIENT }))).toBe(true);
  });

  it('permite quando o perfil coincide', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.PROVIDER]);
    expect(guard.canActivate(contextWith({ role: Role.PROVIDER }))).toBe(true);
  });

  it('bloqueia quando o perfil não coincide', () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.PROVIDER]);
    expect(() => guard.canActivate(contextWith({ role: Role.CLIENT }))).toThrow(
      ForbiddenException,
    );
  });
});
