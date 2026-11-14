import { CryptoOpaqueTokenService } from './crypto-opaque-token.service.js';

describe('CryptoOpaqueTokenService', () => {
  const service = new CryptoOpaqueTokenService();

  it('gera tokens de 64 caracteres hexadecimais, todos diferentes', () => {
    const tokens = new Set(
      Array.from({ length: 50 }, () => service.generate()),
    );
    expect(tokens.size).toBe(50);
    for (const token of tokens) expect(token).toMatch(/^[0-9a-f]{64}$/);
  });

  it('o hash é determinístico e diferente do token', () => {
    const token = service.generate();
    expect(service.hash(token)).toBe(service.hash(token));
    expect(service.hash(token)).not.toBe(token);
    expect(service.hash(token)).toMatch(/^[0-9a-f]{64}$/);
  });
});
