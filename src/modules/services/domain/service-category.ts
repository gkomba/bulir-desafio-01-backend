/** Categorias dos serviços: uma lista fixa, para o catálogo se poder filtrar. */
export const ServiceCategory = {
  HOME: 'HOME',
  BEAUTY: 'BEAUTY',
  TECHNOLOGY: 'TECHNOLOGY',
  EDUCATION: 'EDUCATION',
  HEALTH: 'HEALTH',
  EVENTS: 'EVENTS',
  AUTOMOTIVE: 'AUTOMOTIVE',
  OTHER: 'OTHER',
} as const;

export type ServiceCategory =
  (typeof ServiceCategory)[keyof typeof ServiceCategory];

/** A categoria de um serviço criado sem a indicar (e dos que já existiam). */
export const DEFAULT_SERVICE_CATEGORY: ServiceCategory = ServiceCategory.OTHER;
