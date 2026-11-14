export const BookingStatus = {
  CONFIRMED: 'CONFIRMED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;

export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];

export interface BookingEntity {
  id: string;
  clientId: string;
  providerId: string;
  serviceId: string;
  /** Instantâneo do serviço no momento da reserva. */
  serviceName: string;
  priceCents: number;
  status: BookingStatus;
  scheduledAt: Date;
  cancelledAt: Date | null;
  completedAt: Date | null;
  idempotencyKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewBooking {
  clientId: string;
  providerId: string;
  serviceId: string;
  serviceName: string;
  priceCents: number;
  scheduledAt: Date;
  idempotencyKey: string | null;
}
