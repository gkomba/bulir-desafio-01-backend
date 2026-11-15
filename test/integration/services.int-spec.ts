import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { ServiceCategory } from '../../src/modules/services/domain/service-category.js';
import { PrismaServiceRepository } from '../../src/modules/services/infrastructure/prisma-service.repository.js';
import { PrismaService } from '../../src/shared/database/prisma.service.js';

/**
 * Testes de integração contra um Postgres real, com as migrações aplicadas:
 *   DATABASE_URL=... npx prisma migrate deploy && npm run test:int
 */
const url = process.env.DATABASE_URL;

describe.skipIf(!url)('Serviços e categorias com Postgres real', () => {
  let prisma: PrismaService;
  let services: PrismaServiceRepository;

  beforeAll(async () => {
    prisma = new PrismaService({
      getOrThrow: () => url,
    } as unknown as ConfigService);
    await prisma.$connect();
    services = new PrismaServiceRepository(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  /** Um prestador novo, para cada teste ter o seu catálogo isolado. */
  const newProvider = async () => {
    const id = randomUUID();
    return prisma.user.create({
      data: {
        fullName: `Prestador ${id}`,
        nif: id.replace(/-/g, '').slice(0, 14),
        email: `${id}@int.test`,
        passwordHash: 'hash',
        role: 'PROVIDER',
      },
    });
  };
  const draft = (
    providerId: string,
    name: string,
    category: ServiceCategory,
  ) => ({
    providerId,
    name,
    description: 'd',
    priceCents: 1_000,
    category,
    imageUrl: null,
  });

  it('guarda e devolve a categoria', async () => {
    const p = await newProvider();
    const s = await services.create(draft(p.id, 'Corte', 'BEAUTY'));
    expect(s.category).toBe('BEAUTY');
    expect((await services.findById(s.id))?.category).toBe('BEAUTY');
  });

  it('a base de dados dá "Outros" a um serviço inserido sem categoria', async () => {
    const p = await newProvider();
    const row = await prisma.service.create({
      data: {
        providerId: p.id,
        name: 'Sem categoria',
        description: 'd',
        priceCents: 1,
      },
    });
    expect(row.category).toBe('OTHER');
  });

  it('a base de dados recusa uma categoria que não existe', async () => {
    const p = await newProvider();
    await expect(
      prisma.$executeRaw`INSERT INTO services (id, "providerId", name, description, "priceCents", category, "updatedAt")
        VALUES (${randomUUID()}, ${p.id}, 'x', 'd', 1, 'CASA', now())`,
    ).rejects.toThrow();
  });

  it('filtra por categoria, com o total e a paginação', async () => {
    const p = await newProvider();
    for (let i = 1; i <= 3; i++)
      await services.create(draft(p.id, `Corte ${i}`, 'BEAUTY'));
    await services.create(draft(p.id, 'Massagem', 'HEALTH'));

    const page = await services.list({
      page: 2,
      pageSize: 2,
      providerId: p.id,
      category: 'BEAUTY',
    });
    expect(page).toMatchObject({ total: 3, page: 2 });
    expect(page.items.map((s) => s.name)).toEqual(['Corte 1']);
    expect(
      (await services.list({ page: 1, pageSize: 20, providerId: p.id })).total,
    ).toBe(4);
    expect(
      (
        await services.list({
          page: 1,
          pageSize: 20,
          providerId: p.id,
          category: 'AUTOMOTIVE',
        })
      ).total,
    ).toBe(0);
  });

  it('um serviço removido deixa de contar na categoria', async () => {
    const p = await newProvider();
    const s = await services.create(draft(p.id, 'Corte', 'BEAUTY'));
    await services.softDelete(s.id);
    expect(
      (
        await services.list({
          page: 1,
          pageSize: 20,
          providerId: p.id,
          category: 'BEAUTY',
        })
      ).total,
    ).toBe(0);
  });

  it('um serviço novo fica sem imagem', async () => {
    const p = await newProvider();
    const s = await services.create(draft(p.id, 'Corte', 'BEAUTY'));
    expect(s.imageUrl).toBeNull();
    expect((await services.findById(s.id))?.imageUrl).toBeNull();
  });

  it('guarda o endereço da imagem, e null tira-a', async () => {
    const p = await newProvider();
    const url =
      'https://res.cloudinary.com/n/image/upload/v1/bulir/services/a.jpg';
    const s = await services.create({
      ...draft(p.id, 'Corte', 'BEAUTY'),
      imageUrl: url,
    });
    expect(s.imageUrl).toBe(url);
    const sem = await services.update(s.id, { imageUrl: null });
    expect(sem.imageUrl).toBeNull();
  });

  it('editar outro campo mantém a imagem', async () => {
    const p = await newProvider();
    const url =
      'https://res.cloudinary.com/n/image/upload/v1/bulir/services/a.jpg';
    const s = await services.create({
      ...draft(p.id, 'Corte', 'BEAUTY'),
      imageUrl: url,
    });
    const depois = await services.update(s.id, { name: 'Outro' });
    expect(depois).toMatchObject({ name: 'Outro', imageUrl: url });
  });

  it('a lista traz a imagem de cada serviço', async () => {
    const p = await newProvider();
    const url =
      'https://res.cloudinary.com/n/image/upload/v1/bulir/services/a.jpg';
    await services.create({ ...draft(p.id, 'Com', 'BEAUTY'), imageUrl: url });
    await services.create(draft(p.id, 'Sem', 'BEAUTY'));
    const page = await services.list({
      page: 1,
      pageSize: 10,
      providerId: p.id,
    });
    expect(page.items.map((i) => [i.name, i.imageUrl])).toEqual([
      ['Sem', null],
      ['Com', url],
    ]);
  });

  it('muda a categoria sem mexer no resto', async () => {
    const p = await newProvider();
    const s = await services.create(draft(p.id, 'Corte', 'BEAUTY'));
    const updated = await services.update(s.id, { category: 'HEALTH' });
    expect(updated).toMatchObject({
      name: 'Corte',
      priceCents: 1_000,
      category: 'HEALTH',
    });
  });
});
