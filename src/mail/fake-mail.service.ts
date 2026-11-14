import { MailService } from './mail.service.js';

export class FakeMailService extends MailService {
  readonly sent: { to: string; resetUrl: string }[] = [];

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    this.sent.push({ to, resetUrl });
  }
}
