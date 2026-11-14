import { EmailOrNifAlreadyRegisteredError } from '../domain/auth.errors.js';
import {
  type AuthContext,
  createAuthContext,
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

  it('rejeita e-mail duplicado', async () => {
    await ctx.registerUser.execute(validRegistration);
    await expect(
      ctx.registerUser.execute({ ...validRegistration, nif: '987654321' }),
    ).rejects.toBeInstanceOf(EmailOrNifAlreadyRegisteredError);
  });

  it('rejeita NIF duplicado', async () => {
    await ctx.registerUser.execute(validRegistration);
    await expect(
      ctx.registerUser.execute({
        ...validRegistration,
        email: 'outro@exemplo.com',
      }),
    ).rejects.toBeInstanceOf(EmailOrNifAlreadyRegisteredError);
  });
});
