import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InMemoryUserRepository } from '../users/in-memory-user.repository.js';
import { Role } from '../users/role.enum.js';
import { AuthService } from './auth.service.js';
import type { RegisterDto } from './dto/register.dto.js';

const dto = {
  fullName: 'Ana Silva',
  nif: '123456789',
  email: 'ana@exemplo.com',
  password: 'senha-forte-123',
  role: Role.CLIENT,
} satisfies RegisterDto;

describe('AuthService', () => {
  let service: AuthService;
  let jwt: JwtService;

  beforeEach(() => {
    jwt = new JwtService({ secret: 'test-secret' });
    service = new AuthService(new InMemoryUserRepository(), jwt);
  });

  it('regista utilizador sem expor o hash da senha', async () => {
    const user = await service.register(dto);
    expect(user).toMatchObject({ email: dto.email, role: Role.CLIENT });
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('rejeita e-mail duplicado', async () => {
    await service.register(dto);
    await expect(
      service.register({ ...dto, nif: '987654321' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejeita NIF duplicado', async () => {
    await service.register(dto);
    await expect(
      service.register({ ...dto, email: 'outro@exemplo.com' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('faz login e emite token com id e perfil', async () => {
    const created = await service.register(dto);
    const { token } = await service.login({
      email: dto.email,
      password: dto.password,
    });
    const payload = await jwt.verifyAsync(token);
    expect(payload).toMatchObject({ sub: created.id, role: Role.CLIENT });
  });

  it('rejeita senha errada e e-mail inexistente com a mesma resposta', async () => {
    await service.register(dto);
    await expect(
      service.login({ email: dto.email, password: 'errada-errada' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      service.login({ email: 'nao@existe.com', password: 'errada-errada' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
