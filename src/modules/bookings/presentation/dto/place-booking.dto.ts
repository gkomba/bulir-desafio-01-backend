import { IsISO8601, IsUUID } from 'class-validator';

export class PlaceBookingDto {
  @IsUUID()
  serviceId: string;

  /** Data e hora do serviço, em ISO 8601 (ex.: 2026-12-01T10:00:00Z). */
  @IsISO8601({ strict: true })
  scheduledAt: string;
}
