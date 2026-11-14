import { BcryptPasswordHasher } from './bcrypt-password-hasher.js';

describe('BcryptPasswordHasher', () => {
  const hasher = new BcryptPasswordHasher(4);

  it('gera hash diferente da senha e diferente a cada chamada (salt)', async () => {
    const a = await hasher.hash('senha-forte-123');
    const b = await hasher.hash('senha-forte-123');
    expect(a).not.toBe('senha-forte-123');
    expect(a).not.toBe(b);
  });

  it('valida a senha certa e rejeita a errada', async () => {
    const hash = await hasher.hash('senha-forte-123');
    expect(await hasher.compare('senha-forte-123', hash)).toBe(true);
    expect(await hasher.compare('outra-senha', hash)).toBe(false);
  });

  it('com hash nulo devolve sempre false', async () => {
    expect(await hasher.compare('qualquer', null)).toBe(false);
  });

  it('usa 12 rounds por defeito', async () => {
    const hash = await new BcryptPasswordHasher().hash('x');
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
  });
});
