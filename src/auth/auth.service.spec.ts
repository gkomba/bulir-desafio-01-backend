import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { FakeMailService } from '../mail/fake-mail.service.js';
import { InMemoryUserRepository } from '../users/in-memory-user.repository.js';
import { Role } from '../users/role.enum.js';
import { accessTokenSignOptions } from './auth.jwt.js';
import { AuthService } from './auth.service.js';
import { InMemoryRefreshTokenRepository } from './refresh-token/in-memory-refresh-token.repository.js';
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
  let refreshTokens: InMemoryRefreshTokenRepository;

  const tokenFromMail = (): string =>
    new URL(mail.sent.at(-1)!.resetUrl).searchParams.get('token')!;

  beforeEach(() => {
    jwt = new JwtService({
      secret: 'test-secret',
      signOptions: accessTokenSignOptions,
    });
    mail = new FakeMailService();
    refreshTokens = new InMemoryRefreshTokenRepository();
    const users = new InMemoryUserRepository();
    service = new AuthService(
      users,
      jwt,
      new InMemoryPasswordResetRepository(users),
      refreshTokens,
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
    const { tokens } = await service.login({
      email: dto.email,
      password: dto.password,
    });
    const payload = await jwt.verifyAsync(tokens.accessToken);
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
      ).resolves.toHaveProperty('tokens.accessToken');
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

  describe('sessão com refresh token', () => {
    const login = async () => {
      await service.register(dto);
      return service.login({ email: dto.email, password: dto.password });
    };

    afterEach(() => {
      vi.useRealTimers();
    });

    it('emite access token de 15 minutos', async () => {
      const { tokens } = await login();
      const { iat, exp } = await jwt.verifyAsync(tokens.accessToken);
      expect(exp - iat).toBe(15 * 60);
    });

    it('guarda só o hash do refresh token, válido por 30 dias', async () => {
      const { tokens } = await login();
      const [stored] = refreshTokens.tokens;
      expect(stored.tokenHash).not.toBe(tokens.refreshToken);
      expect(stored.tokenHash).toMatch(/^[0-9a-f]{64}$/);
      const days = (stored.expiresAt.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(29.99);
      expect(days).toBeLessThanOrEqual(30);
    });

    it('rotaciona o refresh token e emite novo access token', async () => {
      const { tokens, user } = await login();
      const next = await service.refresh(tokens.refreshToken);
      expect(next.refreshToken).not.toBe(tokens.refreshToken);
      expect(await jwt.verifyAsync(next.accessToken)).toMatchObject({
        sub: user.id,
      });
    });

    it('rejeita refresh sem token', async () => {
      await expect(service.refresh(undefined)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('rejeita refresh token desconhecido', async () => {
      await expect(service.refresh('f'.repeat(64))).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('deteta reutilização e revoga todas as sessões do utilizador', async () => {
      const { tokens } = await login();
      const rotated = await service.refresh(tokens.refreshToken);

      await expect(service.refresh(tokens.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(
        service.refresh(rotated.refreshToken),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejeita refresh token expirado (31 dias)', async () => {
      const { tokens } = await login();
      vi.useFakeTimers({ now: Date.now() + 31 * 86_400_000 });
      await expect(service.refresh(tokens.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('logout revoga o refresh token', async () => {
      const { tokens } = await login();
      await service.logout(tokens.refreshToken);
      await expect(service.refresh(tokens.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('logout sem cookie não falha', async () => {
      await expect(service.logout(undefined)).resolves.toBeUndefined();
    });

    it('redefinir a senha revoga as sessões abertas', async () => {
      const { tokens } = await login();
      await service.forgotPassword({ email: dto.email });
      await service.resetPassword({
        token: tokenFromMail(),
        password: 'nova-senha-456',
      });
      await expect(service.refresh(tokens.refreshToken)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });
});
