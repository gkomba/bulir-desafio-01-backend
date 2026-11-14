import { ACCESS_COOKIE_NAME } from './auth.constants.js';
import { accessTokenFrom, isMobileClient } from './auth.tokens.js';

type Req = Parameters<typeof accessTokenFrom>[0];
const req = (
  headers: Record<string, string> = {},
  cookies?: Record<string, unknown>,
): Req => ({ headers, cookies }) as unknown as Req;

describe('accessTokenFrom', () => {
  it('lê o token do cookie', () => {
    expect(accessTokenFrom(req({}, { [ACCESS_COOKIE_NAME]: 'abc' }))).toBe(
      'abc',
    );
  });

  it('lê o token de Authorization: Bearer, sem distinguir maiúsculas no esquema', () => {
    expect(accessTokenFrom(req({ authorization: 'Bearer abc' }))).toBe('abc');
    expect(accessTokenFrom(req({ authorization: 'bearer abc' }))).toBe('abc');
  });

  it('dá prioridade ao cookie sobre o cabeçalho', () => {
    expect(
      accessTokenFrom(
        req(
          { authorization: 'Bearer do-cabecalho' },
          { [ACCESS_COOKIE_NAME]: 'do-cookie' },
        ),
      ),
    ).toBe('do-cookie');
  });

  it.each([
    ['sem nada', req()],
    ['esquema diferente', req({ authorization: 'Basic abc' })],
    ['sem token', req({ authorization: 'Bearer' })],
    ['token vazio', req({ authorization: 'Bearer ' })],
    ['com partes a mais', req({ authorization: 'Bearer a b' })],
    ['cookie vazio', req({}, { [ACCESS_COOKIE_NAME]: '' })],
    ['cookie que não é texto', req({}, { [ACCESS_COOKIE_NAME]: 1 })],
  ])('devolve undefined: %s', (_name, request) => {
    expect(accessTokenFrom(request)).toBeUndefined();
  });
});

describe('isMobileClient', () => {
  it('só é verdade com X-Client-Type: mobile', () => {
    expect(isMobileClient(req({ 'x-client-type': 'mobile' }))).toBe(true);
    expect(isMobileClient(req({ 'x-client-type': 'web' }))).toBe(false);
    expect(isMobileClient(req())).toBe(false);
  });
});
