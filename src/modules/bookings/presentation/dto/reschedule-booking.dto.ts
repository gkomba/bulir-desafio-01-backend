import { IsISO8601 } from 'class-validator';

export class RescheduleBookingDto {
  /** Nova data e hora do serviço, em ISO 8601. */
  @IsISO8601({ strict: true })
  scheduledAt: string;
}
