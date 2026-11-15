import { randomUUID } from 'node:crypto';
import type { NewUser, UserEntity } from '../domain/user.entity.js';
import { UserRepository } from '../domain/user.repository.js';

export class InMemoryUserRepository extends UserRepository {
  private readonly items: UserEntity[] = [];

  async findById(id: string): Promise<UserEntity | null> {
    return this.items.find((u) => u.id === id) ?? null;
  }

  async findByIds(ids: string[]): Promise<UserEntity[]> {
    return this.items.filter((u) => ids.includes(u.id));
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.items.find((u) => u.email === email) ?? null;
  }

  async findByNif(nif: string): Promise<UserEntity | null> {
    return this.items.find((u) => u.nif === nif) ?? null;
  }

  async existsByEmailOrNif(
    email: string,
    nif: string | null,
  ): Promise<boolean> {
    return this.items.some(
      (u) => u.email === email || (nif !== null && u.nif === nif),
    );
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
