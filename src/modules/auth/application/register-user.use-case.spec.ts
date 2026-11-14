import {
  EmailOrNifAlreadyRegisteredError,
  InvalidNifForRoleError,
} from '../domain/auth.errors.js';
import {
  type AuthContext,
  createAuthContext,
  validProviderRegistration,
  validRegistration,
} from '../testing/auth-test-context.js';

describe('RegisterUser', () => {
  let ctx: AuthContext;
  beforeEach(() => {
    ctx = createAuthContext();
  });

  it('regista o utilizador sem expor o hash da senha', async () => {
    const user = await ctx.registerUser.execute(validRegistration);
    expect(user).toMatchObject({ email: 'ana@exemplo.com', role: 'CLIENT' });
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('guarda a senha como hash e não em texto simples', async () => {
    await ctx.registerUser.execute(validRegistration);
    const stored = await ctx.users.findByEmail(validRegistration.email);
    expect(stored!.passwordHash).not.toBe(validRegistration.password);
    expect(
      await ctx.hasher.compare(
        validRegistration.password,
        stored!.passwordHash,
      ),
    ).toBe(true);
  });

  describe('clientes (sem NIF)', () => {
    it('regista só com nome, e-mail e senha e fica sem NIF', async () => {
      const user = await ctx.registerUser.execute(validRegistration);
      expect(user).toMatchObject({ role: 'CLIENT', nif: null });
    });

    it('permite vários clientes sem NIF', async () => {
      await ctx.registerUser.execute(validRegistration);
      await expect(
        ctx.registerUser.execute({
          ...validRegistration,
          email: 'outra@exemplo.com',
        }),
      ).resolves.toMatchObject({ nif: null });
    });

    it('rejeita um cliente com NIF', async () => {
      await expect(
        ctx.registerUser.execute({ ...validRegistration, nif: '123456789' }),
      ).rejects.toThrow('Clientes não têm NIF');
      expect(await ctx.users.findByEmail(validRegistration.email)).toBeNull();
    });

    it('rejeita e-mail duplicado', async () => {
      await ctx.registerUser.execute(validRegistration);
      await expect(
        ctx.registerUser.execute({
          ...validRegistration,
          fullName: 'Outra Ana',
        }),
      ).rejects.toBeInstanceOf(EmailOrNifAlreadyRegisteredError);
    });
  });

  describe('prestadores (NIF obrigatório)', () => {
    it('regista com NIF', async () => {
      const user = await ctx.registerUser.execute(validProviderRegistration);
      expect(user).toMatchObject({ role: 'PROVIDER', nif: '123456789' });
    });

    it('rejeita um prestador sem NIF', async () => {
      const { nif: _omit, ...withoutNif } = validProviderRegistration;
      await expect(ctx.registerUser.execute(withoutNif)).rejects.toBeInstanceOf(
        InvalidNifForRoleError,
      );
      expect(
        await ctx.users.findByEmail(validProviderRegistration.email),
      ).toBeNull();
    });

    it('rejeita NIF duplicado', async () => {
      await ctx.registerUser.execute(validProviderRegistration);
      await expect(
        ctx.registerUser.execute({
          ...validProviderRegistration,
          email: 'outro@exemplo.com',
        }),
      ).rejects.toBeInstanceOf(EmailOrNifAlreadyRegisteredError);
    });

    it('rejeita e-mail duplicado, mesmo com outro NIF', async () => {
      await ctx.registerUser.execute(validProviderRegistration);
      await expect(
        ctx.registerUser.execute({
          ...validProviderRegistration,
          nif: '987654321',
        }),
      ).rejects.toBeInstanceOf(EmailOrNifAlreadyRegisteredError);
    });

    it('o e-mail de um cliente também conta para os prestadores', async () => {
      await ctx.registerUser.execute(validRegistration);
      await expect(
        ctx.registerUser.execute({
          ...validProviderRegistration,
          email: validRegistration.email,
        }),
      ).rejects.toBeInstanceOf(EmailOrNifAlreadyRegisteredError);
    });
  });
});
