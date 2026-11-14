import { Injectable } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { PasswordHasher } from '../domain/password-hasher.js';

export const DEFAULT_BCRYPT_ROUNDS = 12;

@Injectable()
export class BcryptPasswordHasher extends PasswordHasher {
  private readonly dummyHash: string;

  constructor(private readonly rounds = DEFAULT_BCRYPT_ROUNDS) {
    super();
    this.dummyHash = bcrypt.hashSync('dummy-password', rounds);
  }

  hash(plain: string): Promise<string> {
    return bcrypt.hash(plain, this.rounds);
  }

  async compare(plain: string, hash: string | null): Promise<boolean> {
    const matches = await bcrypt.compare(plain, hash ?? this.dummyHash);
    return hash !== null && matches;
  }
}
