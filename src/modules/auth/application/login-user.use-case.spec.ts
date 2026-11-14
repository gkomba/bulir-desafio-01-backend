import { InvalidCredentialsError } from '../domain/auth.errors.js';
import {
  type AuthContext,
  createAuthContext,
  validProviderRegistration,
  validRegistration,
} from '../testing/auth-test-context.js';

describe('LoginUser', () => {
  let ctx: AuthContext;
  const credentials = {
    email: validRegistration.email,
    password: validRegistration.password,
  };

  beforeEach(async () => {
    ctx = createAuthContext();
    await ctx.registerUser.execute(validRegistration);
  });

  it('emite access token com id e perfil e devolve o utilizador público', async () => {
    const { tokens, user } = await ctx.loginUser.execute(credentials);
    expect(await ctx.accessTokens.verify(tokens.accessToken)).toEqual({
      id: user.id,
      role: 'CLIENT',
    });
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('emite access token de 15 minutos', async () => {
    const { tokens } = await ctx.loginUser.execute(credentials);
    const { iat, exp } = await ctx.jwt.verifyAsync(tokens.accessToken);
    expect(exp - iat).toBe(15 * 60);
  });

  it('guarda só o hash do refresh token, válido por 30 dias', async () => {
    const { tokens } = await ctx.loginUser.execute(credentials);
    const [stored] = ctx.refreshTokens.tokens;
    expect(stored.tokenHash).toBe(ctx.opaqueTokens.hash(tokens.refreshToken));
    expect(stored.tokenHash).not.toBe(tokens.refreshToken);
    const days = (stored.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.99);
    expect(days).toBeLessThanOrEqual(30);
  });

  it('rejeita senha errada', async () => {
    await expect(
      ctx.loginUser.execute({ ...credentials, password: 'errada-errada' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it('rejeita e-mail inexistente com o mesmo erro da senha errada', async () => {
    const wrongPassword = await ctx.loginUser
      .execute({ ...credentials, password: 'errada-errada' })
      .catch((e) => e);
    const unknownEmail = await ctx.loginUser
      .execute({ email: 'nao@existe.com', password: 'errada-errada' })
      .catch((e) => e);
    expect(unknownEmail).toBeInstanceOf(InvalidCredentialsError);
    expect(unknownEmail.message).toBe(wrongPassword.message);
  });

  describe('com o NIF', () => {
    const provider = validProviderRegistration;

    beforeEach(async () => {
      await ctx.registerUser.execute(provider);
    });

    it('entra com o NIF e a senha de um prestador', async () => {
      const { tokens, user } = await ctx.loginUser.execute({
        nif: provider.nif,
        password: provider.password,
      });
      expect(user.email).toBe(provider.email);
      expect(await ctx.accessTokens.verify(tokens.accessToken)).toEqual({
        id: user.id,
        role: 'PROVIDER',
      });
    });

    it('rejeita senha errada com o NIF', async () => {
      await expect(
        ctx.loginUser.execute({ nif: provider.nif, password: 'errada-errada' }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
    });

    it('rejeita NIF inexistente com o mesmo erro da senha errada', async () => {
      const wrongPassword = await ctx.loginUser
        .execute({ nif: provider.nif, password: 'errada-errada' })
        .catch((e) => e);
      const unknownNif = await ctx.loginUser
        .execute({ nif: '000000000', password: provider.password })
        .catch((e) => e);
      expect(unknownNif).toBeInstanceOf(InvalidCredentialsError);
      expect(unknownNif.message).toBe(wrongPassword.message);
    });

    it('rejeita um pedido sem e-mail nem NIF', async () => {
      await expect(
        ctx.loginUser.execute({ password: provider.password }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
    });
  });
});
