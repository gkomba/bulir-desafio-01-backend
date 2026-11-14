import { InvalidSessionError } from '../domain/auth.errors.js';
import {
  type AuthContext,
  createAuthContext,
  validRegistration,
} from '../testing/auth-test-context.js';

describe('RefreshSession', () => {
  let ctx: AuthContext;

  const login = () =>
    ctx.loginUser.execute({
      email: validRegistration.email,
      password: validRegistration.password,
    });

  beforeEach(async () => {
    ctx = createAuthContext();
    await ctx.registerUser.execute(validRegistration);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rotaciona o refresh token e emite novo access token', async () => {
    const { tokens, user } = await login();
    const next = await ctx.refreshSession.execute(tokens.refreshToken);
    expect(next.refreshToken).not.toBe(tokens.refreshToken);
    expect(await ctx.accessTokens.verify(next.accessToken)).toMatchObject({
      id: user.id,
    });
  });

  it('rejeita pedido sem token', async () => {
    await expect(ctx.refreshSession.execute(undefined)).rejects.toBeInstanceOf(
      InvalidSessionError,
    );
  });

  it('rejeita token desconhecido', async () => {
    await expect(
      ctx.refreshSession.execute('f'.repeat(64)),
    ).rejects.toBeInstanceOf(InvalidSessionError);
  });

  it('deteta reutilização e revoga todas as sessões do utilizador', async () => {
    const { tokens } = await login();
    const rotated = await ctx.refreshSession.execute(tokens.refreshToken);

    await expect(
      ctx.refreshSession.execute(tokens.refreshToken),
    ).rejects.toBeInstanceOf(InvalidSessionError);
    await expect(
      ctx.refreshSession.execute(rotated.refreshToken),
    ).rejects.toBeInstanceOf(InvalidSessionError);
  });

  it('rejeita refresh token expirado (31 dias)', async () => {
    const { tokens } = await login();
    vi.useFakeTimers({ now: Date.now() + 31 * 86_400_000 });
    await expect(
      ctx.refreshSession.execute(tokens.refreshToken),
    ).rejects.toBeInstanceOf(InvalidSessionError);
  });

  it('aceita o refresh token ainda dentro dos 30 dias', async () => {
    const { tokens } = await login();
    vi.useFakeTimers({ now: Date.now() + 29 * 86_400_000 });
    await expect(
      ctx.refreshSession.execute(tokens.refreshToken),
    ).resolves.toHaveProperty('accessToken');
  });
});
