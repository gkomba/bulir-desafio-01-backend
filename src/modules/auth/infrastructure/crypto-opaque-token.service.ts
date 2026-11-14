import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { OpaqueTokenService } from '../domain/opaque-token.service.js';

@Injectable()
export class CryptoOpaqueTokenService extends OpaqueTokenService {
  generate(): string {
    return randomBytes(32).toString('hex');
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
