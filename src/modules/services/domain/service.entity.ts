export interface ServiceEntity {
  id: string;
  providerId: string;
  name: string;
  description: string;
  /** Preço em cêntimos, inteiro, para evitar erros de vírgula flutuante. */
  priceCents: number;
  createdAt: Date;
  updatedAt: Date;
}

export type NewService = Omit<ServiceEntity, 'id' | 'createdAt' | 'updatedAt'>;

export type ServicePatch = Partial<
  Pick<ServiceEntity, 'name' | 'description' | 'priceCents'>
>;
