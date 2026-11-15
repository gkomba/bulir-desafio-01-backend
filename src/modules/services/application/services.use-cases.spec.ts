import type { ServiceCategory } from '../domain/service-category.js';
import {
  ImageUploadsUnavailableError,
  InvalidServiceImageError,
  NotServiceOwnerError,
  ServiceNotFoundError,
} from '../domain/services.errors.js';
import {
  createServicesContext,
  type ServicesContext,
  validService,
} from '../testing/services-test-context.js';

describe('casos de uso de serviços', () => {
  let ctx: ServicesContext;
  beforeEach(() => {
    ctx = createServicesContext();
  });

  describe('CreateService', () => {
    it('associa o serviço ao prestador indicado', async () => {
      const service = await ctx.createService.execute('p1', validService);
      expect(service).toMatchObject({ ...validService, providerId: 'p1' });
      expect(service.id).toBeTruthy();
    });
  });

  describe('imagem', () => {
    const IMAGEM = 'https://imagens.teste/a.jpg';
    const OUTRA = 'https://imagens.teste/b.jpg';

    it('um serviço novo começa sem imagem', async () => {
      const s = await ctx.createService.execute('p1', validService);
      expect(s.imageUrl).toBeNull();
    });

    it('guarda a imagem indicada ao criar', async () => {
      const s = await ctx.createService.execute('p1', {
        ...validService,
        imageUrl: IMAGEM,
      });
      expect(s.imageUrl).toBe(IMAGEM);
    });

    it('imageUrl a null ao criar é o mesmo que não ter imagem', async () => {
      const s = await ctx.createService.execute('p1', {
        ...validService,
        imageUrl: null,
      });
      expect(s.imageUrl).toBeNull();
    });

    it.each([
      'https://evil.com/a.jpg',
      'http://imagens.teste/a.jpg',
      'javascript:alert(1)',
      'a.jpg',
      '',
    ])(
      'recusa criar com um endereço que não é de uma imagem enviada: "%s"',
      async (imageUrl) => {
        await expect(
          ctx.createService.execute('p1', { ...validService, imageUrl }),
        ).rejects.toBeInstanceOf(InvalidServiceImageError);
        expect(
          (await ctx.listServices.execute({ page: 1, pageSize: 20 })).total,
        ).toBe(0);
      },
    );

    it('o dono põe e muda a imagem', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      expect(
        (await ctx.updateService.execute('p1', id, { imageUrl: IMAGEM }))
          .imageUrl,
      ).toBe(IMAGEM);
      expect(
        (await ctx.updateService.execute('p1', id, { imageUrl: OUTRA }))
          .imageUrl,
      ).toBe(OUTRA);
    });

    it('null tira a imagem, e não mexe no resto', async () => {
      const { id } = await ctx.createService.execute('p1', {
        ...validService,
        imageUrl: IMAGEM,
      });
      const s = await ctx.updateService.execute('p1', id, { imageUrl: null });
      expect(s).toMatchObject({ ...validService, imageUrl: null });
    });

    it('editar outro campo mantém a imagem', async () => {
      const { id } = await ctx.createService.execute('p1', {
        ...validService,
        imageUrl: IMAGEM,
      });
      const s = await ctx.updateService.execute('p1', id, {
        name: 'Outro nome',
      });
      expect(s.imageUrl).toBe(IMAGEM);
    });

    it('recusa mudar para um endereço estranho, e a imagem anterior fica', async () => {
      const { id } = await ctx.createService.execute('p1', {
        ...validService,
        imageUrl: IMAGEM,
      });
      await expect(
        ctx.updateService.execute('p1', id, {
          imageUrl: 'https://evil.com/x.jpg',
        }),
      ).rejects.toBeInstanceOf(InvalidServiceImageError);
      expect((await ctx.getService.execute(id)).imageUrl).toBe(IMAGEM);
    });

    it("recusa mudar para um texto vazio: não se grava '' como imagem", async () => {
      const { id } = await ctx.createService.execute('p1', {
        ...validService,
        imageUrl: IMAGEM,
      });
      await expect(
        ctx.updateService.execute('p1', id, { imageUrl: '' }),
      ).rejects.toBeInstanceOf(InvalidServiceImageError);
      expect((await ctx.getService.execute(id)).imageUrl).toBe(IMAGEM);
    });

    it('quem não é o dono não muda a imagem (403 antes de validar o endereço)', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      await expect(
        ctx.updateService.execute('p2', id, { imageUrl: IMAGEM }),
      ).rejects.toBeInstanceOf(NotServiceOwnerError);
    });

    it('com o armazenamento indisponível, nenhuma imagem é aceite, mas tirá-la ainda se pode', async () => {
      const { id } = await ctx.createService.execute('p1', {
        ...validService,
        imageUrl: IMAGEM,
      });
      ctx.images.available = false;
      await expect(
        ctx.createService.execute('p1', { ...validService, imageUrl: IMAGEM }),
      ).rejects.toBeInstanceOf(InvalidServiceImageError);
      expect(
        (await ctx.updateService.execute('p1', id, { imageUrl: null }))
          .imageUrl,
      ).toBeNull();
    });

    it('autorizar um envio devolve a autorização do armazenamento', () => {
      expect(
        ctx.authorizeImageUpload.execute(new Date('2026-11-15T10:00:00Z')),
      ).toMatchObject({
        uploadUrl: 'https://upload.teste/imagens',
        timestamp: Math.floor(
          new Date('2026-11-15T10:00:00Z').getTime() / 1000,
        ),
      });
    });

    it('autorizar um envio falha se o armazenamento não está configurado', () => {
      ctx.images.available = false;
      expect(() => ctx.authorizeImageUpload.execute()).toThrow(
        ImageUploadsUnavailableError,
      );
    });
  });

  describe('categorias', () => {
    it('sem categoria, o serviço fica em "Outros"', async () => {
      const service = await ctx.createService.execute('p1', validService);
      expect(service.category).toBe('OTHER');
    });

    it('guarda a categoria indicada', async () => {
      const service = await ctx.createService.execute('p1', {
        ...validService,
        category: 'BEAUTY',
      });
      expect(service.category).toBe('BEAUTY');
    });

    it('o dono muda a categoria sem mexer no resto', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      const updated = await ctx.updateService.execute('p1', id, {
        category: 'HEALTH',
      });
      expect(updated).toMatchObject({ ...validService, category: 'HEALTH' });
    });

    describe('filtrar a lista', () => {
      beforeEach(async () => {
        const novo = (
          providerId: string,
          name: string,
          category: ServiceCategory,
        ) =>
          ctx.createService.execute(providerId, {
            ...validService,
            name,
            category,
          });
        await novo('p1', 'Corte 1', 'BEAUTY');
        await novo('p1', 'Corte 2', 'BEAUTY');
        await novo('p2', 'Corte 3', 'BEAUTY');
        await novo('p1', 'Massagem', 'HEALTH');
        await ctx.createService.execute('p2', {
          ...validService,
          name: 'Sem categoria',
        });
      });

      it('só devolve a categoria pedida, com o total certo', async () => {
        const page = await ctx.listServices.execute({
          page: 1,
          pageSize: 20,
          category: 'BEAUTY',
        });
        expect(page.total).toBe(3);
        expect(page.items.map((s) => s.name)).toEqual([
          'Corte 3',
          'Corte 2',
          'Corte 1',
        ]);
      });

      it('combina com o filtro por prestador', async () => {
        const page = await ctx.listServices.execute({
          page: 1,
          pageSize: 20,
          providerId: 'p1',
          category: 'BEAUTY',
        });
        expect(page.items.map((s) => s.name)).toEqual(['Corte 2', 'Corte 1']);
      });

      it('pagina dentro da categoria', async () => {
        const page = await ctx.listServices.execute({
          page: 2,
          pageSize: 2,
          category: 'BEAUTY',
        });
        expect(page).toMatchObject({ total: 3, page: 2 });
        expect(page.items.map((s) => s.name)).toEqual(['Corte 1']);
      });

      it('os serviços sem categoria aparecem em "Outros"', async () => {
        const page = await ctx.listServices.execute({
          page: 1,
          pageSize: 20,
          category: 'OTHER',
        });
        expect(page.items.map((s) => s.name)).toEqual(['Sem categoria']);
      });

      it('sem filtro, devolve todas as categorias', async () => {
        const page = await ctx.listServices.execute({ page: 1, pageSize: 20 });
        expect(page.total).toBe(5);
      });

      it('uma categoria sem serviços devolve a lista vazia', async () => {
        const page = await ctx.listServices.execute({
          page: 1,
          pageSize: 20,
          category: 'AUTOMOTIVE',
        });
        expect(page).toMatchObject({ total: 0, items: [] });
      });

      it('um serviço removido deixa de aparecer na categoria', async () => {
        const { items } = await ctx.listServices.execute({
          page: 1,
          pageSize: 20,
          category: 'HEALTH',
        });
        await ctx.deleteService.execute('p1', items[0]!.id);
        const depois = await ctx.listServices.execute({
          page: 1,
          pageSize: 20,
          category: 'HEALTH',
        });
        expect(depois.total).toBe(0);
      });
    });
  });

  describe('GetService', () => {
    it('devolve o serviço existente', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      await expect(ctx.getService.execute(id)).resolves.toMatchObject({ id });
    });

    it('falha quando não existe', async () => {
      await expect(ctx.getService.execute('x')).rejects.toBeInstanceOf(
        ServiceNotFoundError,
      );
    });
  });

  describe('ListServices', () => {
    beforeEach(async () => {
      for (let i = 1; i <= 5; i++) {
        await ctx.createService.execute(i <= 3 ? 'p1' : 'p2', {
          ...validService,
          name: `Serviço ${i}`,
        });
      }
    });

    it('lista do mais recente para o mais antigo, com total', async () => {
      const page = await ctx.listServices.execute({ page: 1, pageSize: 20 });
      expect(page.total).toBe(5);
      expect(page.items.map((s) => s.name)).toEqual([
        'Serviço 5',
        'Serviço 4',
        'Serviço 3',
        'Serviço 2',
        'Serviço 1',
      ]);
    });

    it('pagina', async () => {
      const second = await ctx.listServices.execute({ page: 2, pageSize: 2 });
      expect(second.items.map((s) => s.name)).toEqual([
        'Serviço 3',
        'Serviço 2',
      ]);
      expect(second.total).toBe(5);
    });

    it('filtra por prestador', async () => {
      const page = await ctx.listServices.execute({
        page: 1,
        pageSize: 20,
        providerId: 'p2',
      });
      expect(page.total).toBe(2);
      expect(page.items.every((s) => s.providerId === 'p2')).toBe(true);
    });

    it('não lista serviços removidos', async () => {
      const [first] = (await ctx.listServices.execute({ page: 1, pageSize: 1 }))
        .items;
      await ctx.deleteService.execute(first.providerId, first.id);
      const page = await ctx.listServices.execute({ page: 1, pageSize: 20 });
      expect(page.total).toBe(4);
    });
  });

  describe('UpdateService', () => {
    it('altera só os campos enviados', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      const updated = await ctx.updateService.execute('p1', id, {
        priceCents: 750_000,
      });
      expect(updated).toMatchObject({ ...validService, priceCents: 750_000 });
    });

    it('ignora campos undefined em vez de apagar os existentes', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      const updated = await ctx.updateService.execute('p1', id, {
        name: undefined,
        priceCents: 1,
      });
      expect(updated).toMatchObject({ ...validService, priceCents: 1 });
    });

    it('só o prestador dono pode alterar', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      await expect(
        ctx.updateService.execute('p2', id, { name: 'Roubado' }),
      ).rejects.toBeInstanceOf(NotServiceOwnerError);
      await expect(ctx.getService.execute(id)).resolves.toMatchObject({
        name: validService.name,
      });
    });

    it('falha quando o serviço não existe', async () => {
      await expect(
        ctx.updateService.execute('p1', 'x', { name: 'Novo nome' }),
      ).rejects.toBeInstanceOf(ServiceNotFoundError);
    });
  });

  describe('DeleteService', () => {
    it('remove o serviço do dono', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      await ctx.deleteService.execute('p1', id);
      await expect(ctx.getService.execute(id)).rejects.toBeInstanceOf(
        ServiceNotFoundError,
      );
    });

    it('só o prestador dono pode remover', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      await expect(ctx.deleteService.execute('p2', id)).rejects.toBeInstanceOf(
        NotServiceOwnerError,
      );
      await expect(ctx.getService.execute(id)).resolves.toMatchObject({ id });
    });

    it('falha ao remover duas vezes', async () => {
      const { id } = await ctx.createService.execute('p1', validService);
      await ctx.deleteService.execute('p1', id);
      await expect(ctx.deleteService.execute('p1', id)).rejects.toBeInstanceOf(
        ServiceNotFoundError,
      );
    });
  });
});
