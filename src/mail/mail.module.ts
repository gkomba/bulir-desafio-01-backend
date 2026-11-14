import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service.js';
import { ResendMailService } from './resend-mail.service.js';

@Global()
@Module({
  providers: [{ provide: MailService, useClass: ResendMailService }],
  exports: [MailService],
})
export class MailModule {}
