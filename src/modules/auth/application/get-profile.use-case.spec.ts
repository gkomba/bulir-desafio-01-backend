import { UserNotFoundError } from '../domain/auth.errors.js';
import {
  createAuthContext,
  validRegistration,
} from '../testing/auth-test-context.js';

describe('GetProfile', () => {
  it('devolve o utilizador sem o hash da senha', async () => {
    const ctx = createAuthContext();
    const { id } = await ctx.registerUser.execute(validRegistration);
    const profile = await ctx.getProfile.execute(id);
    expect(profile).toMatchObject({ id, email: validRegistration.email });
    expect(profile).not.toHaveProperty('passwordHash');
  });

  it('falha se o utilizador já não existe', async () => {
    await expect(
      createAuthContext().getProfile.execute('inexistente'),
    ).rejects.toBeInstanceOf(UserNotFoundError);
  });
});
