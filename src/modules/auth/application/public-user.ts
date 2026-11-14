import type { UserEntity } from '../../users/domain/user.entity.js';

export type PublicUser = Omit<UserEntity, 'passwordHash'>;

export function toPublicUser({
  passwordHash: _omit,
  ...rest
}: UserEntity): PublicUser {
  return rest;
}
