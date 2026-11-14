import { Logger } from '@nestjs/common';
import {
  type AuthContext,
  createAuthContext,
  FRONTEND,
  tokenFromMail,
  validRegistration,
} from '../testing/auth-test-context.js';

describe('ForgotPassword', () => {
  let ctx: AuthContext;
  beforeEach(async () => {
    ctx = createAuthContext();
    await ctx.registerUser.execute(validRegistration);
  });

  it('não envia e-mail nem falha quando a conta não existe', async () => {
    await expect(
      ctx.forgotPassword.execute('nao@existe.com'),
    ).resolves.toBeUndefined();
    expect(ctx.mail.sent).toHaveLength(0);
  });

  it('envia link com token de 64 caracteres para o e-mail da conta', async () => {
    await ctx.forgotPassword.execute(validRegistration.email);
    expect(ctx.mail.sent[0].to).toBe(validRegistration.email);
    expect(ctx.mail.sent[0].resetUrl).toMatch(
      new RegExp(`^${FRONTEND}/reset-password\\?token=[0-9a-f]{64}$`),
    );
  });

  it('não guarda o token em texto simples', async () => {
    await ctx.forgotPassword.execute(validRegistration.email);
    expect(ctx.passwordResets.tokens[0].tokenHash).toBe(
      ctx.opaqueTokens.hash(tokenFromMail(ctx)),
    );
  });

  it('não falha se o envio do e-mail falhar', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    vi.spyOn(ctx.mail, 'sendPasswordReset').mockRejectedValue(
      new Error('boom'),
    );
    await expect(
      ctx.forgotPassword.execute(validRegistration.email),
    ).resolves.toBeUndefined();
  });
});
