import { MAX_BALANCE_CENTS } from './user.repository.js';

describe('MAX_BALANCE_CENTS', () => {
  it('é 50 000 000,00 Kz, em cêntimos', () => {
    expect(MAX_BALANCE_CENTS).toBe(50_000_000 * 100);
    expect(MAX_BALANCE_CENTS).toBe(5_000_000_000);
  });

  it('é maior do que cabe num inteiro de 32 bits, por isso o saldo é BIGINT', () => {
    expect(MAX_BALANCE_CENTS).toBeGreaterThan(2 ** 31 - 1);
  });

  it('cabe com folga num number do JavaScript (sem perda de precisão)', () => {
    expect(MAX_BALANCE_CENTS * 2).toBeLessThan(Number.MAX_SAFE_INTEGER);
  });
});
