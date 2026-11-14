export abstract class MailSender {
  abstract sendPasswordReset(to: string, resetUrl: string): Promise<void>;
}
