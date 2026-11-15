import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { MAX_BALANCE_CENTS } from '../../src/modules/users/domain/user.repository.js';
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

  it('findByNif encontra um prestador e devolve null para um NIF que não existe', async () => {
    const nif = uniqueNif();
    const provider = await users.create(draft('PROVIDER', nif));
    expect((await users.findByNif(nif))?.id).toBe(provider.id);
    expect(await users.findByNif(uniqueNif())).toBeNull();
  });

  it('findByIds devolve só os utilizadores pedidos', async () => {
    const a = await users.create(draft('CLIENT', null));
    const b = await users.create(draft('PROVIDER', uniqueNif()));
    await users.create(draft('CLIENT', null));

    const found = await users.findByIds([a.id, b.id]);
    expect(found.map((u) => u.id).sort()).toEqual([a.id, b.id].sort());
    expect(found.find((u) => u.id === a.id)?.fullName).toBe(a.fullName);
  });

  it('findByIds ignora ids que não existem e aceita uma lista vazia', async () => {
    const a = await users.create(draft('CLIENT', null));
    const found = await users.findByIds([a.id, randomUUID()]);
    expect(found.map((u) => u.id)).toEqual([a.id]);
    expect(await users.findByIds([])).toEqual([]);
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

  describe('saldo em BIGINT (teto de 50 000 000,00 Kz)', () => {
    it('guarda e lê saldos acima de 2^31 cêntimos sem perder precisão', async () => {
      const user = await users.create(draft('CLIENT', null));
      await prisma.user.update({
        where: { id: user.id },
        data: { balanceCents: MAX_BALANCE_CENTS },
      });

      const found = await users.findById(user.id);
      expect(found!.balanceCents).toBe(5_000_000_000);
      expect(typeof found!.balanceCents).toBe('number');
      expect((await users.findByEmail(user.email))!.balanceCents).toBe(
        5_000_000_000,
      );
    });

    it('o saldo lido é serializável em JSON (um bigint não seria)', async () => {
      const user = await users.create(draft('CLIENT', null));
      await prisma.user.update({
        where: { id: user.id },
        data: { balanceCents: 4_999_999_999 },
      });
      const found = await users.findById(user.id);
      expect(JSON.parse(JSON.stringify(found)).balanceCents).toBe(
        4_999_999_999,
      );
    });

    it('um utilizador novo começa com saldo 0 (number)', async () => {
      const user = await users.create(draft('CLIENT', null));
      expect(user.balanceCents).toBe(0);
    });

    it('a base de dados continua a recusar saldo negativo', async () => {
      const user = await users.create(draft('CLIENT', null));
      await expect(
        prisma.$executeRaw`UPDATE users SET "balanceCents" = -1 WHERE id = ${user.id}`,
      ).rejects.toThrow();
    });
  });
});
