import { ServiceCategory as PrismaServiceCategory } from '../../../generated/prisma/enums.js';
import {
  DEFAULT_SERVICE_CATEGORY,
  ServiceCategory,
} from './service-category.js';

describe('ServiceCategory', () => {
  it('tem as mesmas categorias que o enum da base de dados', () => {
    expect(Object.values(ServiceCategory).sort()).toEqual(
      Object.values(PrismaServiceCategory).sort(),
    );
  });

  it('a categoria por omissão existe e é "Outros"', () => {
    expect(DEFAULT_SERVICE_CATEGORY).toBe('OTHER');
    expect(Object.values(ServiceCategory)).toContain(DEFAULT_SERVICE_CATEGORY);
  });
});
