import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import type { UserEntity } from '../users/user.entity.js';
import { UserRepository } from '../users/user.repository.js';
import type { JwtPayload } from './auth-user.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';

const BCRYPT_ROUNDS = 12;
// Hash fictício para igualar o tempo de resposta quando o e-mail não existe.
const DUMMY_HASH = bcrypt.hashSync('dummy-password', BCRYPT_ROUNDS);

export type PublicUser = Omit<UserEntity, 'passwordHash'>;

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly jwt: JwtService,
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

  async me(id: string): Promise<PublicUser> {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException('Utilizador não encontrado');
    return this.toPublic(user);
  }

  private toPublic({ passwordHash: _omit, ...rest }: UserEntity): PublicUser {
    return rest;
  }
}
