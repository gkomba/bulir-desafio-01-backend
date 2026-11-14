import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { MailSender } from '../domain/mail-sender.js';

@Injectable()
export class ResendMailSender extends MailSender {
  private readonly client: Resend;
  private readonly from: string;

  constructor(config: ConfigService) {
    super();
    this.client = new Resend(config.getOrThrow<string>('RESEND_API_KEY'));
    this.from = config.get<string>('MAIL_FROM') ?? 'onboarding@resend.dev';
  }

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    const { error } = await this.client.emails.send({
      from: this.from,
      to,
      subject: 'Recuperação de senha',
      html: `<p>Recebemos um pedido para redefinir a tua senha.</p>
<p><a href="${resetUrl}">Redefinir senha</a></p>
<p>O link expira em 15 minutos. Se não pediste, ignora este e-mail.</p>`,
    });
    if (error) throw new Error(`Falha ao enviar e-mail: ${error.message}`);
  }
}
