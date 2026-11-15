import { assertStrongJwtSecret } from './jwt-secret.js';

const forte = 'a'.repeat(64);

describe('assertStrongJwtSecret', () => {
  it('em produção aceita um segredo longo', () => {
    expect(assertStrongJwtSecret(forte, 'production')).toBe(forte);
  });

  it.each(['change-me', 'CHANGE-ME-agora', 'secret', 'curto', 'a'.repeat(31)])(
    'em produção recusa "%s"',
    (segredo) => {
      expect(() => assertStrongJwtSecret(segredo, 'production')).toThrow(
        /JWT_SECRET é fraco/,
      );
    },
  );

  it.each(['Production', ' production ', 'PRODUCTION'])(
    'o NODE_ENV "%s" também conta como produção',
    (env) => {
      expect(() => assertStrongJwtSecret('change-me', env)).toThrow(
        /JWT_SECRET é fraco/,
      );
    },
  );

  it('aceita exatamente 32 caracteres', () => {
    expect(assertStrongJwtSecret('b'.repeat(32), 'production')).toHaveLength(
      32,
    );
  });

  it.each([undefined, 'development', 'test'])(
    'fora de produção (%s) não impede o desenvolvimento',
    (env) => {
      expect(assertStrongJwtSecret('change-me', env)).toBe('change-me');
    },
  );
});
