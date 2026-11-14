import {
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
