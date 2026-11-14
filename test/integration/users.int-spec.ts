import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { PrismaUserRepository } from '../../src/modules/users/infrastructure/prisma-user.repository.js';
import { PrismaService } from '../../src/shared/database/prisma.service.js';

/**
 * Testes de integração contra um Postgres real, com as migrações aplicadas:
 *   DATABASE_URL=... npx prisma migrate deploy && npm run test:int
 */
const url = process.env.DATABASE_URL;

describe.skipIf(!url)('Utilizadores e NIF com Postgres real', () => {
  let prisma: PrismaService;
  let users: PrismaUserRepository;

  beforeAll(async () => {
    prisma = new PrismaService({
      getOrThrow: () => url,
    } as unknown as ConfigService);
    await prisma.$connect();
    users = new PrismaUserRepository(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const draft = (role: 'CLIENT' | 'PROVIDER', nif: string | null) => {
    const id = randomUUID();
    return {
      fullName: `Teste ${id}`,
      nif,
      email: `${id}@int.test`,
      passwordHash: 'hash',
      role,
    } as const;
  };
  const uniqueNif = () => randomUUID().replace(/-/g, '').slice(0, 14);

  it('o cliente fica guardado sem NIF', async () => {
    const client = await users.create(draft('CLIENT', null));
    expect(client.nif).toBeNull();
    expect((await users.findById(client.id))!.nif).toBeNull();
  });

  it('vários clientes sem NIF convivem (NULL não colide na restrição única)', async () => {
    await users.create(draft('CLIENT', null));
    await expect(users.create(draft('CLIENT', null))).resolves.toMatchObject({
      nif: null,
    });
  });

  it('o prestador guarda o NIF', async () => {
    const nif = uniqueNif();
    const provider = await users.create(draft('PROVIDER', nif));
    expect(provider.nif).toBe(nif);
  });

  it('a base de dados recusa um prestador sem NIF', async () => {
    await expect(users.create(draft('PROVIDER', null))).rejects.toThrow();
  });

  it('a base de dados recusa dois utilizadores com o mesmo NIF', async () => {
    const nif = uniqueNif();
    await users.create(draft('PROVIDER', nif));
    await expect(users.create(draft('PROVIDER', nif))).rejects.toThrow();
  });

  it('existsByEmailOrNif: sem NIF só compara o e-mail', async () => {
    const existing = await users.create(draft('CLIENT', null));
    expect(await users.existsByEmailOrNif(existing.email, null)).toBe(true);
    expect(await users.existsByEmailOrNif('outro@int.test', null)).toBe(false);
  });

  it('existsByEmailOrNif: com NIF compara o e-mail e o NIF', async () => {
    const nif = uniqueNif();
    const provider = await users.create(draft('PROVIDER', nif));
    expect(await users.existsByEmailOrNif('novo@int.test', nif)).toBe(true);
    expect(await users.existsByEmailOrNif(provider.email, uniqueNif())).toBe(
      true,
    );
    expect(await users.existsByEmailOrNif('novo@int.test', uniqueNif())).toBe(
      false,
    );
  });
});
