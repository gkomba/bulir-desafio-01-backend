import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { FakeMailService } from '../mail/fake-mail.service.js';
import { InMemoryUserRepository } from '../users/in-memory-user.repository.js';
import { Role } from '../users/role.enum.js';
import { AuthService } from './auth.service.js';
import { InMemoryPasswordResetRepository } from './password-reset/in-memory-password-reset.repository.js';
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
  let mail: FakeMailService;

  const tokenFromMail = (): string =>
    new URL(mail.sent.at(-1)!.resetUrl).searchParams.get('token')!;

  beforeEach(() => {
    jwt = new JwtService({ secret: 'test-secret' });
    mail = new FakeMailService();
    const users = new InMemoryUserRepository();
    service = new AuthService(
      users,
      jwt,
      new InMemoryPasswordResetRepository(users),
      mail,
      new ConfigService({ FRONTEND_URL: 'http://front.test' }),
    );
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

  describe('recuperação de senha', () => {
    it('não envia e-mail nem falha quando a conta não existe', async () => {
      await expect(
        service.forgotPassword({ email: 'nao@existe.com' }),
      ).resolves.toBeUndefined();
      expect(mail.sent).toHaveLength(0);
    });

    it('envia link com token e permite redefinir a senha', async () => {
      await service.register(dto);
      await service.forgotPassword({ email: dto.email });
      expect(mail.sent[0].resetUrl).toMatch(
        /^http:\/\/front\.test\/reset-password\?token=[0-9a-f]{64}$/,
      );

      await service.resetPassword({
        token: tokenFromMail(),
        password: 'nova-senha-456',
      });

      await expect(
        service.login({ email: dto.email, password: dto.password }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(
        service.login({ email: dto.email, password: 'nova-senha-456' }),
      ).resolves.toHaveProperty('token');
    });

    it('não permite reutilizar o token', async () => {
      await service.register(dto);
      await service.forgotPassword({ email: dto.email });
      const token = tokenFromMail();
      await service.resetPassword({ token, password: 'nova-senha-456' });
      await expect(
        service.resetPassword({ token, password: 'outra-senha-789' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejeita token inexistente', async () => {
      await expect(
        service.resetPassword({
          token: 'a'.repeat(64),
          password: 'qualquer-123',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejeita token expirado', async () => {
      await service.register(dto);
      await service.forgotPassword({ email: dto.email });
      vi.useFakeTimers({ now: Date.now() + 16 * 60 * 1000 });
      try {
        await expect(
          service.resetPassword({
            token: tokenFromMail(),
            password: 'nova-senha-456',
          }),
        ).rejects.toBeInstanceOf(BadRequestException);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
