import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateServiceDto } from './create-service.dto.js';
import { ListServicesQueryDto } from './list-services.query.js';
import { UpdateServiceDto } from './update-service.dto.js';

const errorsOf = async <T extends object>(
  cls: new () => T,
  plain: object,
): Promise<string[]> =>
  (await validate(plainToInstance(cls, plain))).map((e) => e.property);

const valid = {
  name: 'Corte de cabelo',
  description: 'Corte masculino',
  priceCents: 500_000,
};

describe('DTOs de serviços', () => {
  describe('CreateServiceDto', () => {
    it('aceita um serviço válido', async () => {
      expect(await errorsOf(CreateServiceDto, valid)).toEqual([]);
    });

    it.each([
      ['nome curto', { name: 'ab' }, 'name'],
      ['nome muito longo', { name: 'a'.repeat(121) }, 'name'],
      ['descrição vazia', { description: '   ' }, 'description'],
      [
        'descrição muito longa',
        { description: 'a'.repeat(1001) },
        'description',
      ],
      ['preço zero', { priceCents: 0 }, 'priceCents'],
      ['preço negativo', { priceCents: -1 }, 'priceCents'],
      ['preço decimal', { priceCents: 10.5 }, 'priceCents'],
      ['preço em texto', { priceCents: '500' }, 'priceCents'],
      ['preço acima do limite', { priceCents: 1_000_000_001 }, 'priceCents'],
    ])('rejeita %s', async (_name, override, field) => {
      expect(
        await errorsOf(CreateServiceDto, { ...valid, ...override }),
      ).toContain(field);
    });

    it('apara espaços no nome e na descrição', () => {
      const dto = plainToInstance(CreateServiceDto, {
        ...valid,
        name: '  Corte  ',
        description: '  Texto ',
      });
      expect(dto).toMatchObject({ name: 'Corte', description: 'Texto' });
    });
  });

  describe('imageUrl', () => {
    const url =
      'https://res.cloudinary.com/n/image/upload/v1/bulir/services/a.jpg';

    it('é opcional ao criar e ao editar', async () => {
      expect(await errorsOf(CreateServiceDto, valid)).toEqual([]);
      expect(await errorsOf(UpdateServiceDto, {})).toEqual([]);
    });

    it('aceita um texto, ou null para tirar a imagem', async () => {
      expect(
        await errorsOf(CreateServiceDto, { ...valid, imageUrl: url }),
      ).toEqual([]);
      expect(await errorsOf(UpdateServiceDto, { imageUrl: url })).toEqual([]);
      expect(await errorsOf(UpdateServiceDto, { imageUrl: null })).toEqual([]);
    });

    it.each([123, true, {}, ['a']])('recusa %j', async (imageUrl) => {
      expect(await errorsOf(CreateServiceDto, { ...valid, imageUrl })).toEqual([
        'imageUrl',
      ]);
      expect(await errorsOf(UpdateServiceDto, { imageUrl })).toEqual([
        'imageUrl',
      ]);
    });

    it('recusa mais de 500 caracteres', async () => {
      const longo = `https://x.com/${'a'.repeat(490)}`;
      expect(
        await errorsOf(CreateServiceDto, { ...valid, imageUrl: longo }),
      ).toEqual(['imageUrl']);
      expect(await errorsOf(UpdateServiceDto, { imageUrl: longo })).toEqual([
        'imageUrl',
      ]);
    });
  });

  describe('categoria', () => {
    it.each([
      'HOME',
      'BEAUTY',
      'TECHNOLOGY',
      'EDUCATION',
      'HEALTH',
      'EVENTS',
      'AUTOMOTIVE',
      'OTHER',
    ])('aceita %s ao criar, editar e filtrar', async (category) => {
      expect(await errorsOf(CreateServiceDto, { ...valid, category })).toEqual(
        [],
      );
      expect(await errorsOf(UpdateServiceDto, { category })).toEqual([]);
      expect(await errorsOf(ListServicesQueryDto, { category })).toEqual([]);
    });

    it('é opcional ao criar', async () => {
      expect(await errorsOf(CreateServiceDto, valid)).toEqual([]);
    });

    it.each(['casa', 'Home', 'CASA', '', 'home ', 1])(
      'recusa %j',
      async (category) => {
        expect(
          await errorsOf(CreateServiceDto, { ...valid, category }),
        ).toEqual(['category']);
        expect(await errorsOf(UpdateServiceDto, { category })).toEqual([
          'category',
        ]);
        expect(await errorsOf(ListServicesQueryDto, { category })).toEqual([
          'category',
        ]);
      },
    );
  });

  describe('UpdateServiceDto', () => {
    it('aceita só alguns campos, ou nenhum', async () => {
      expect(await errorsOf(UpdateServiceDto, { priceCents: 100 })).toEqual([]);
      expect(await errorsOf(UpdateServiceDto, {})).toEqual([]);
    });

    it('continua a validar os campos enviados', async () => {
      expect(await errorsOf(UpdateServiceDto, { name: 'ab' })).toContain(
        'name',
      );
      expect(await errorsOf(UpdateServiceDto, { priceCents: 0 })).toContain(
        'priceCents',
      );
    });
  });

  describe('ListServicesQueryDto', () => {
    it('usa página 1 e 20 por página por defeito', async () => {
      const dto = plainToInstance(ListServicesQueryDto, {});
      expect(await validate(dto)).toEqual([]);
      expect(dto).toMatchObject({ page: 1, pageSize: 20 });
    });

    it('converte texto em número, como vem na query string', async () => {
      const dto = plainToInstance(ListServicesQueryDto, {
        page: '2',
        pageSize: '50',
      });
      expect(await validate(dto)).toEqual([]);
      expect(dto).toMatchObject({ page: 2, pageSize: 50 });
    });

    it.each([
      [{ page: '0' }, 'page'],
      [{ pageSize: '101' }, 'pageSize'],
      [{ pageSize: 'abc' }, 'pageSize'],
      [{ providerId: 'nao-e-uuid' }, 'providerId'],
    ])('rejeita %j', async (query, field) => {
      expect(await errorsOf(ListServicesQueryDto, query)).toContain(field);
    });
  });
});
