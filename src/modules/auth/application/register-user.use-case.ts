import { Injectable } from '@nestjs/common';
import type { Role } from '../../users/domain/role.enum.js';
import { UserRepository } from '../../users/domain/user.repository.js';
import { EmailOrNifAlreadyRegisteredError } from '../domain/auth.errors.js';
import { PasswordHasher } from '../domain/password-hasher.js';
import { type PublicUser, toPublicUser } from './public-user.js';

export interface RegisterUserInput {
  fullName: string;
  nif: string;
  email: string;
  password: string;
  role: Role;
}

@Injectable()
export class RegisterUser {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute(input: RegisterUserInput): Promise<PublicUser> {
    if (await this.users.existsByEmailOrNif(input.email, input.nif)) {
      throw new EmailOrNifAlreadyRegisteredError();
    }
    const user = await this.users.create({
      fullName: input.fullName,
      nif: input.nif,
      email: input.email,
      passwordHash: await this.hasher.hash(input.password),
      role: input.role,
    });
    return toPublicUser(user);
  }
}
