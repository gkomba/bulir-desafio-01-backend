import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ForgotPasswordDto } from './forgot-password.dto.js';
import { LoginDto } from './login.dto.js';
import { RefreshTokenDto } from './refresh-token.dto.js';
import { RegisterDto } from './register.dto.js';
import { ResetPasswordDto } from './reset-password.dto.js';

const validRegister = {
  fullName: 'Ana Silva',
  email: 'ana@exemplo.com',
  password: 'senha-forte-123',
  role: 'CLIENT',
};

const errorsOf = async <T extends object>(
  cls: new () => T,
  plain: object,
): Promise<string[]> =>
  (await validate(plainToInstance(cls, plain))).map((e) => e.property);

describe('validação dos DTOs', () => {
  describe('RegisterDto', () => {
    it('aceita um cliente só com nome, e-mail e senha', async () => {
      expect(await errorsOf(RegisterDto, validRegister)).toEqual([]);
    });

    it('aceita um prestador com NIF', async () => {
      expect(
        await errorsOf(RegisterDto, {
          ...validRegister,
          role: 'PROVIDER',
          nif: '123456789',
        }),
      ).toEqual([]);
    });

    it('deixa a regra "NIF só para prestadores" para o caso de uso', async () => {
      // O DTO só valida o formato do NIF quando vem; a obrigatoriedade por perfil é regra de negócio.
      expect(
        await errorsOf(RegisterDto, { ...validRegister, role: 'PROVIDER' }),
      ).toEqual([]);
    });

    it.each([
      ['nif curto', { nif: '12345678' }, 'nif'],
      ['nif vazio', { nif: '' }, 'nif'],
      ['nif com símbolos', { nif: '12345-6789' }, 'nif'],
      ['nif longo', { nif: '1'.repeat(15) }, 'nif'],
      ['e-mail inválido', { email: 'sem-arroba' }, 'email'],
      ['senha curta', { password: '1234567' }, 'password'],
      [
        'senha acima do limite do bcrypt',
        { password: 'a'.repeat(73) },
        'password',
      ],
      ['perfil desconhecido', { role: 'ADMIN' }, 'role'],
      ['nome curto', { fullName: 'Ab' }, 'fullName'],
    ])('rejeita %s', async (_name, override, field) => {
      expect(
        await errorsOf(RegisterDto, { ...validRegister, ...override }),
      ).toContain(field);
    });

    it('normaliza e-mail, NIF e nome', async () => {
      const dto = plainToInstance(RegisterDto, {
        ...validRegister,
        fullName: '  Ana Silva  ',
        nif: ' abc123456 ',
        email: '  ANA@Exemplo.COM ',
      });
      expect(dto).toMatchObject({
        fullName: 'Ana Silva',
        nif: 'ABC123456',
        email: 'ana@exemplo.com',
      });
    });
  });

  describe('LoginDto e ForgotPasswordDto', () => {
    it('normalizam o e-mail', () => {
      expect(
        plainToInstance(LoginDto, { email: ' A@B.com ', password: 'x' }).email,
      ).toBe('a@b.com');
      expect(
        plainToInstance(ForgotPasswordDto, { email: ' A@B.com ' }).email,
      ).toBe('a@b.com');
    });

    it('rejeitam e-mail inválido', async () => {
      expect(await errorsOf(LoginDto, { email: 'x', password: 'y' })).toContain(
        'email',
      );
      expect(await errorsOf(ForgotPasswordDto, { email: 'x' })).toContain(
        'email',
      );
    });
  });

  describe('LoginDto com NIF', () => {
    it('aceita só o e-mail ou só o NIF', async () => {
      expect(
        await errorsOf(LoginDto, { email: 'a@b.com', password: 'x' }),
      ).toEqual([]);
      expect(
        await errorsOf(LoginDto, { nif: '123456789', password: 'x' }),
      ).toEqual([]);
    });

    it('normaliza o NIF para maiúsculas, sem espaços', () => {
      expect(
        plainToInstance(LoginDto, { nif: ' 123456789la1 ', password: 'x' }).nif,
      ).toBe('123456789LA1');
    });

    it.each([
      ['NIF curto', { nif: '12345678', password: 'x' }, ['nif']],
      ['NIF com símbolos', { nif: '12345-6789', password: 'x' }, ['nif']],
      [
        'e-mail e NIF juntos',
        { email: 'a@b.com', nif: '123456789', password: 'x' },
        ['email', 'nif'],
      ],
      ['sem e-mail nem NIF', { password: 'x' }, ['email', 'nif']],
    ])('rejeita %s', async (_name, plain, fields) => {
      expect(await errorsOf(LoginDto, plain)).toEqual(fields);
    });
  });

  describe('ResetPasswordDto', () => {
    const token = 'a'.repeat(64);

    it('aceita token de 64 caracteres e senha válida', async () => {
      expect(
        await errorsOf(ResetPasswordDto, { token, password: 'nova-senha-456' }),
      ).toEqual([]);
    });

    it('rejeita token com tamanho errado e senha curta', async () => {
      expect(
        await errorsOf(ResetPasswordDto, { token: 'curto', password: '123' }),
      ).toEqual(expect.arrayContaining(['token', 'password']));
    });
  });

  describe('RefreshTokenDto', () => {
    it('aceita um corpo vazio (a web usa o cookie)', async () => {
      expect(await errorsOf(RefreshTokenDto, {})).toEqual([]);
    });

    it('aceita o refresh token em texto', async () => {
      expect(await errorsOf(RefreshTokenDto, { refreshToken: 'abc' })).toEqual(
        [],
      );
    });

    it.each([
      ['que não é texto', { refreshToken: 123 }],
      ['demasiado longo', { refreshToken: 'a'.repeat(513) }],
    ])('rejeita um refresh token %s', async (_name, plain) => {
      expect(await errorsOf(RefreshTokenDto, plain)).toEqual(['refreshToken']);
    });
  });
});
