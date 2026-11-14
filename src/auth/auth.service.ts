import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import { MailService } from '../mail/mail.service.js';
import type { UserEntity } from '../users/user.entity.js';
import { UserRepository } from '../users/user.repository.js';
import type { JwtPayload } from './auth-user.js';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import { PasswordResetRepository } from './password-reset/password-reset.repository.js';

const BCRYPT_ROUNDS = 12;
// Hash fictício para igualar o tempo de resposta quando o e-mail não existe.
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const DUMMY_HASH = bcrypt.hashSync('dummy-password', BCRYPT_ROUNDS);

const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

export type PublicUser = Omit<UserEntity, 'passwordHash'>;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UserRepository,
    private readonly jwt: JwtService,
    private readonly passwordResets: PasswordResetRepository,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<PublicUser> {
    if (await this.users.existsByEmailOrNif(dto.email, dto.nif)) {
      throw new ConflictException('E-mail ou NIF já registado');
    }
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const user = await this.users.create({
      fullName: dto.fullName,
      nif: dto.nif,
      email: dto.email,
      passwordHash,
      role: dto.role,
    });
    return this.toPublic(user);
  }

  async login(dto: LoginDto): Promise<{ token: string; user: PublicUser }> {
    const user = await this.users.findByEmail(dto.email);
    const valid = await bcrypt.compare(
      dto.password,
      user?.passwordHash ?? DUMMY_HASH,
    );
    if (!user || !valid) {
      throw new UnauthorizedException('Credenciais inválidas');
    }
    const payload: JwtPayload = { sub: user.id, role: user.role };
    return {
      token: await this.jwt.signAsync(payload),
      user: this.toPublic(user),
    };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<void> {
    const user = await this.users.findByEmail(dto.email);
    if (!user) return;

    const token = randomBytes(32).toString('hex');
    await this.passwordResets.create({
      userId: user.id,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    });

    const baseUrl = this.config.getOrThrow<string>('FRONTEND_URL');
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;
    // Sem await: o tempo de resposta não revela se o e-mail existe.
    void this.mail.sendPasswordReset(user.email, resetUrl).catch((error) => {
      this.logger.error(`Falha ao enviar e-mail de recuperação: ${error}`);
    });
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const ok = await this.passwordResets.consume(
      sha256(dto.token),
      passwordHash,
      new Date(),
    );
    if (!ok) throw new BadRequestException('Token inválido ou expirado');
  }

  async me(id: string): Promise<PublicUser> {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException('Utilizador não encontrado');
    return this.toPublic(user);
  }

  private toPublic({ passwordHash: _omit, ...rest }: UserEntity): PublicUser {
    return rest;
  }
}
