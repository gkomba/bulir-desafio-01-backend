import { randomUUID } from 'node:crypto';
import type { NewUser, UserEntity } from '../domain/user.entity.js';
import { UserRepository } from '../domain/user.repository.js';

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
    const user = { id: randomUUID(), ...data };
    this.items.push(user);
    return user;
  }
}
