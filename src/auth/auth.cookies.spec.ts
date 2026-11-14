import type { Response } from 'express';
import { clearAuthCookies, setAuthCookies } from './auth.cookies.js';

const makeRes = () => {
  const res = { cookie: vi.fn(), clearCookie: vi.fn() };
  return { res, typed: res as unknown as Response };
};

const tokens = { accessToken: 'a', refreshToken: 'r' };

describe('cookies de autenticação', () => {
  it('define access (15 min, rota /) e refresh (30 dias, rota /v1/auth)', () => {
    const { res, typed } = makeRes();
    setAuthCookies(typed, tokens, false);

    expect(res.cookie).toHaveBeenCalledWith('access_token', 'a', {
      httpOnly: true,
      sameSite: 'strict',
      secure: false,
      path: '/',
      maxAge: 15 * 60 * 1000,
    });
    expect(res.cookie).toHaveBeenCalledWith('refresh_token', 'r', {
      httpOnly: true,
      sameSite: 'strict',
      secure: false,
      path: '/v1/auth',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  });

  it('marca os cookies como secure em produção', () => {
    const { res, typed } = makeRes();
    setAuthCookies(typed, tokens, true);
    for (const call of res.cookie.mock.calls) {
      expect(call[2]).toMatchObject({ secure: true });
    }
  });

  it('limpa os dois cookies com os mesmos atributos de rota', () => {
    const { res, typed } = makeRes();
    clearAuthCookies(typed, false);
    expect(res.clearCookie).toHaveBeenCalledWith(
      'access_token',
      expect.objectContaining({ path: '/' }),
    );
    expect(res.clearCookie).toHaveBeenCalledWith(
      'refresh_token',
      expect.objectContaining({ path: '/v1/auth' }),
    );
  });
});
