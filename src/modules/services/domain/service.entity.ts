import type { ServiceCategory } from './service-category.js';

export interface ServiceEntity {
  id: string;
  providerId: string;
  name: string;
  description: string;
  /** Preço em cêntimos, inteiro, para evitar erros de vírgula flutuante. */
  priceCents: number;
  category: ServiceCategory;
  /** Endereço da imagem (guardada fora da API), ou null se o serviço não tem imagem. */
  imageUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewService = Omit<ServiceEntity, 'id' | 'createdAt' | 'updatedAt'>;

export type ServicePatch = Partial<
  Pick<
    ServiceEntity,
    'name' | 'description' | 'priceCents' | 'category' | 'imageUrl'
  >
>;
