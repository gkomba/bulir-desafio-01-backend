import { Injectable } from '@nestjs/common';
import { DepositLimitExceededError } from '../domain/users.errors.js';
import { UserRepository } from '../domain/user.repository.js';

@Injectable()
export class Deposit {
  constructor(private readonly users: UserRepository) {}

  async execute(
    userId: string,
    amountCents: number,
  ): Promise<{ balanceCents: number }> {
    const balanceCents = await this.users.deposit(userId, amountCents);
    if (balanceCents === null) throw new DepositLimitExceededError();
    return { balanceCents };
  }
}
