import {
  InvalidCredentialsError,
  InvalidResetTokenError,
  InvalidSessionError,
} from '../domain/auth.errors.js';
import {
  type AuthContext,
  createAuthContext,
  tokenFromMail,
  validRegistration,
} from '../testing/auth-test-context.js';

describe('ResetPassword', () => {
  let ctx: AuthContext;
  const newPassword = 'nova-senha-456';

  beforeEach(async () => {
    ctx = createAuthContext();
    await ctx.registerUser.execute(validRegistration);
    await ctx.forgotPassword.execute(validRegistration.email);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('troca a senha: a antiga deixa de funcionar e a nova passa a funcionar', async () => {
    await ctx.resetPassword.execute({
      token: tokenFromMail(ctx),
      password: newPassword,
    });

    await expect(
      ctx.loginUser.execute({
        email: validRegistration.email,
        password: validRegistration.password,
      }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(
      ctx.loginUser.execute({
        email: validRegistration.email,
        password: newPassword,
      }),
    ).resolves.toHaveProperty('tokens.accessToken');
  });

  it('não permite reutilizar o token', async () => {
    const token = tokenFromMail(ctx);
    await ctx.resetPassword.execute({ token, password: newPassword });
    await expect(
      ctx.resetPassword.execute({ token, password: 'outra-senha-789' }),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);
  });

  it('rejeita token inexistente', async () => {
    await expect(
      ctx.resetPassword.execute({
        token: 'a'.repeat(64),
        password: newPassword,
      }),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);
  });

  it('rejeita token expirado (16 minutos)', async () => {
    const token = tokenFromMail(ctx);
    vi.useFakeTimers({ now: Date.now() + 16 * 60 * 1000 });
    await expect(
      ctx.resetPassword.execute({ token, password: newPassword }),
    ).rejects.toBeInstanceOf(InvalidResetTokenError);
  });

  it('aceita o token ainda dentro dos 15 minutos', async () => {
    const token = tokenFromMail(ctx);
    vi.useFakeTimers({ now: Date.now() + 14 * 60 * 1000 });
    await expect(
      ctx.resetPassword.execute({ token, password: newPassword }),
    ).resolves.toBeUndefined();
  });

  it('revoga as sessões abertas', async () => {
    const { tokens } = await ctx.loginUser.execute({
      email: validRegistration.email,
      password: validRegistration.password,
    });
    await ctx.resetPassword.execute({
      token: tokenFromMail(ctx),
      password: newPassword,
    });
    await expect(
      ctx.refreshSession.execute(tokens.refreshToken),
    ).rejects.toBeInstanceOf(InvalidSessionError);
  });
});
