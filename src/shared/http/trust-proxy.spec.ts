import { parseTrustProxy } from './trust-proxy.js';

describe('parseTrustProxy', () => {
  it.each([undefined, '', '  '])(
    'sem valor (%j) não confia em nenhum proxy',
    (raw) => {
      expect(parseTrustProxy(raw)).toBeUndefined();
    },
  );

  it.each([
    ['1', 1],
    [' 2 ', 2],
    ['5', 5],
  ])('"%s" são %i proxies', (raw, hops) => {
    expect(parseTrustProxy(raw)).toBe(hops);
  });

  it.each(['0', '-1', '6', '1.5', 'true', 'loopback', '1,2'])(
    'recusa "%s" (nada de "true", que confiaria em qualquer cabeçalho)',
    (raw) => {
      expect(() => parseTrustProxy(raw)).toThrow(/TRUST_PROXY/);
    },
  );
});
