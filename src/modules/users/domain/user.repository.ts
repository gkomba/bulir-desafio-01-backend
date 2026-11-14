import type { NewUser, UserEntity } from './user.entity.js';

export abstract class UserRepository {
  abstract findById(id: string): Promise<UserEntity | null>;
  abstract findByEmail(email: string): Promise<UserEntity | null>;
  abstract existsByEmailOrNif(email: string, nif: string): Promise<boolean>;
  abstract create(data: NewUser): Promise<UserEntity>;
}
