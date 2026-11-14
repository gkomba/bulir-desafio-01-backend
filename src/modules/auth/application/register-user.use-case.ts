import { Injectable } from '@nestjs/common';
import { Role } from '../../users/domain/role.enum.js';
import { UserRepository } from '../../users/domain/user.repository.js';
import {
  EmailOrNifAlreadyRegisteredError,
  InvalidNifForRoleError,
} from '../domain/auth.errors.js';
import { PasswordHasher } from '../domain/password-hasher.js';
import { type PublicUser, toPublicUser } from './public-user.js';

export interface RegisterUserInput {
  fullName: string;
  /** Obrigatório para prestadores; clientes não têm NIF. */
  nif?: string;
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
    const nif = input.nif ?? null;
    if (input.role === Role.PROVIDER && nif === null) {
      throw new InvalidNifForRoleError('PROVIDER');
    }
    if (input.role === Role.CLIENT && nif !== null) {
      throw new InvalidNifForRoleError('CLIENT');
    }
    if (await this.users.existsByEmailOrNif(input.email, nif)) {
      throw new EmailOrNifAlreadyRegisteredError();
    }
    const user = await this.users.create({
      fullName: input.fullName,
      nif,
      email: input.email,
      passwordHash: await this.hasher.hash(input.password),
      role: input.role,
    });
    return toPublicUser(user);
  }
}
