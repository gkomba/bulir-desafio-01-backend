import { JwtService } from '@nestjs/jwt';
import { Role } from '../../users/domain/role.enum.js';
import {
  accessTokenSignOptions,
  JwtAccessTokenService,
} from './jwt-access-token.service.js';

describe('JwtAccessTokenService', () => {
  const jwt = new JwtService({
    secret: 'segredo',
    signOptions: accessTokenSignOptions,
  });
  const service = new JwtAccessTokenService(jwt);
  const user = { id: 'u1', role: Role.PROVIDER };

  afterEach(() => {
    vi.useRealTimers();
  });

  it('guarda o id em sub e o perfil num claim próprio', async () => {
    const payload = await jwt.verifyAsync(await service.sign(user));
    expect(payload).toMatchObject({ sub: 'u1', role: Role.PROVIDER });
  });

  it('valida um token assinado por si', async () => {
    expect(await service.verify(await service.sign(user))).toEqual(user);
  });

  it('rejeita lixo e token assinado com outro segredo', async () => {
    expect(await service.verify('abc.def.ghi')).toBeNull();
    const forged = await new JwtService({ secret: 'outro' }).signAsync({
      sub: 'u1',
      role: Role.PROVIDER,
    });
    expect(await service.verify(forged)).toBeNull();
  });

  it('expira aos 15 minutos', async () => {
    const token = await service.sign(user);
    vi.useFakeTimers({ now: Date.now() + 14 * 60 * 1000 });
    expect(await service.verify(token)).toEqual(user);
    vi.setSystemTime(Date.now() + 2 * 60 * 1000);
    expect(await service.verify(token)).toBeNull();
  });
});
