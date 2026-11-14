import { Inject, Injectable, Logger } from '@nestjs/common';
import { UserRepository } from '../../users/domain/user.repository.js';
import { MailSender } from '../domain/mail-sender.js';
import { OpaqueTokenService } from '../domain/opaque-token.service.js';
import { PasswordResetRepository } from '../domain/password-reset.repository.js';
import { PASSWORD_RESET_TTL_MS } from '../domain/session.policy.js';
import { FRONTEND_URL } from './frontend-url.token.js';

@Injectable()
export class ForgotPassword {
  private readonly logger = new Logger(ForgotPassword.name);

  constructor(
    private readonly users: UserRepository,
    private readonly opaqueTokens: OpaqueTokenService,
    private readonly passwordResets: PasswordResetRepository,
    private readonly mail: MailSender,
    @Inject(FRONTEND_URL) private readonly frontendUrl: string,
  ) {}

  async execute(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user) return;

    const token = this.opaqueTokens.generate();
    await this.passwordResets.create({
      userId: user.id,
      tokenHash: this.opaqueTokens.hash(token),
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    });

    const resetUrl = `${this.frontendUrl}/reset-password?token=${token}`;
    // Sem await: o tempo de resposta não revela se o e-mail existe.
    void this.mail.sendPasswordReset(user.email, resetUrl).catch((error) => {
      this.logger.error(`Falha ao enviar e-mail de recuperação: ${error}`);
    });
  }
}
