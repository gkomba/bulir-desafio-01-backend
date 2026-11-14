import { randomUUID } from 'node:crypto';
import type { NewUser, UserEntity } from '../domain/user.entity.js';
import {
  MAX_BALANCE_CENTS,
  UserRepository,
} from '../domain/user.repository.js';

export class InMemoryUserRepository extends UserRepository {
  private readonly items: UserEntity[] = [];

  async findById(id: string): Promise<UserEntity | null> {
    return this.items.find((u) => u.id === id) ?? null;
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.items.find((u) => u.email === email) ?? null;
  }

  async existsByEmailOrNif(email: string, nif: string): Promise<boolean> {
    return this.items.some((u) => u.email === email || u.nif === nif);
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    const user = this.items.find((u) => u.id === id);
    if (user) user.passwordHash = passwordHash;
  }

  async create(data: NewUser): Promise<UserEntity> {
    const user = { id: randomUUID(), balanceCents: 0, ...data };
    this.items.push(user);
    return user;
  }

  async deposit(userId: string, amountCents: number): Promise<number | null> {
    const user = this.items.find((u) => u.id === userId);
    if (!user || user.balanceCents > MAX_BALANCE_CENTS - amountCents)
      return null;
    user.balanceCents += amountCents;
    return user.balanceCents;
  }

  /** Apoio aos fakes de outros módulos que movem saldo. */
  async balanceOf(userId: string): Promise<number> {
    return this.items.find((u) => u.id === userId)!.balanceCents;
  }

  async setBalance(userId: string, balanceCents: number): Promise<void> {
    this.items.find((u) => u.id === userId)!.balanceCents = balanceCents;
  }

  async adjustBalance(userId: string, deltaCents: number): Promise<void> {
    this.items.find((u) => u.id === userId)!.balanceCents += deltaCents;
  }
}
