import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '../../../users/domain/role.enum.js';
import {
  accessTokenSignOptions,
  JwtAccessTokenService,
} from '../../infrastructure/jwt-access-token.service.js';
import { ACCESS_COOKIE_NAME } from '../auth.constants.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

interface FakeRequest {
  cookies?: Record<string, unknown>;
  headers: Record<string, string>;
  user?: unknown;
}

const contextWith = (request: FakeRequest): ExecutionContext =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  }) as unknown as ExecutionContext;

describe('JwtAuthGuard', () => {
  const secret = 'guard-secret';
  const reflector = new Reflector();
  const jwt = new JwtService({
    secret,
    signOptions: accessTokenSignOptions,
  });
  const guard = new JwtAuthGuard(new JwtAccessTokenService(jwt), reflector);

  beforeEach(() => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('deixa passar rotas públicas sem token', async () => {
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    await expect(guard.canActivate(contextWith({ headers: {} }))).resolves.toBe(
      true,
    );
  });

  it('rejeita pedido sem cookie', async () => {
    await expect(
      guard.canActivate(contextWith({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejeita cookie vazio ou que não é texto', async () => {
    for (const value of ['', 123, { a: 1 }]) {
      await expect(
        guard.canActivate(
          contextWith({
            headers: {},
            cookies: { [ACCESS_COOKIE_NAME]: value },
          }),
        ),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    }
  });

  it('rejeita token com assinatura de outro segredo', async () => {
    const forged = await new JwtService({ secret: 'outro' }).signAsync({
      sub: 'u1',
      role: Role.PROVIDER,
    });
    await expect(
      guard.canActivate(
        contextWith({ headers: {}, cookies: { [ACCESS_COOKIE_NAME]: forged } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('coloca id e perfil do token no request', async () => {
    const token = await jwt.signAsync({ sub: 'u1', role: Role.PROVIDER });
    const request: FakeRequest = {
      headers: {},
      cookies: { [ACCESS_COOKIE_NAME]: token },
    };
    await expect(guard.canActivate(contextWith(request))).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'u1', role: Role.PROVIDER });
  });

  it('aceita o token em Authorization: Bearer (app móvel)', async () => {
    const token = await jwt.signAsync({ sub: 'u2', role: Role.CLIENT });
    const request: FakeRequest = {
      headers: { authorization: `Bearer ${token}` },
    };
    await expect(guard.canActivate(contextWith(request))).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'u2', role: Role.CLIENT });
  });

  it('rejeita um Bearer com token inválido', async () => {
    await expect(
      guard.canActivate(
        contextWith({ headers: { authorization: 'Bearer lixo' } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejeita o token depois dos 15 minutos', async () => {
    const token = await jwt.signAsync({ sub: 'u1', role: Role.CLIENT });
    vi.useFakeTimers({ now: Date.now() + 15 * 60 * 1000 + 1000 });
    await expect(
      guard.canActivate(
        contextWith({ headers: {}, cookies: { [ACCESS_COOKIE_NAME]: token } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
