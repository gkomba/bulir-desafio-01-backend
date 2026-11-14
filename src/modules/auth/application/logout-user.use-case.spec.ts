import { InvalidSessionError } from '../domain/auth.errors.js';
import {
  type AuthContext,
  createAuthContext,
  validRegistration,
} from '../testing/auth-test-context.js';

describe('LogoutUser', () => {
  let ctx: AuthContext;
  beforeEach(async () => {
    ctx = createAuthContext();
    await ctx.registerUser.execute(validRegistration);
  });

  it('revoga o refresh token', async () => {
    const { tokens } = await ctx.loginUser.execute({
      email: validRegistration.email,
      password: validRegistration.password,
    });
    await ctx.logoutUser.execute(tokens.refreshToken);
    await expect(
      ctx.refreshSession.execute(tokens.refreshToken),
    ).rejects.toBeInstanceOf(InvalidSessionError);
  });

  it('não falha sem cookie nem com token desconhecido', async () => {
    await expect(ctx.logoutUser.execute(undefined)).resolves.toBeUndefined();
    await expect(
      ctx.logoutUser.execute('f'.repeat(64)),
    ).resolves.toBeUndefined();
  });
});
