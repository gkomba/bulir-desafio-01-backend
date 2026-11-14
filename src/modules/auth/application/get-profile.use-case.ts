import { Injectable } from '@nestjs/common';
import { UserRepository } from '../../users/domain/user.repository.js';
import { UserNotFoundError } from '../domain/auth.errors.js';
import { type PublicUser, toPublicUser } from './public-user.js';

@Injectable()
export class GetProfile {
  constructor(private readonly users: UserRepository) {}

  async execute(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new UserNotFoundError();
    return toPublicUser(user);
  }
}
