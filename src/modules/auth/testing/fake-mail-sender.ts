import { MailSender } from '../domain/mail-sender.js';

export class FakeMailSender extends MailSender {
  readonly sent: { to: string; resetUrl: string }[] = [];

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    this.sent.push({ to, resetUrl });
  }
}
