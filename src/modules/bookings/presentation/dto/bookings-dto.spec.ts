import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListBookingsQueryDto } from './list-bookings.query.js';
import { PlaceBookingDto } from './place-booking.dto.js';
import { RescheduleBookingDto } from './reschedule-booking.dto.js';

const errorsOf = async <T extends object>(
  cls: new () => T,
  plain: object,
): Promise<string[]> =>
  (await validate(plainToInstance(cls, plain))).map((e) => e.property);

const uuid = '6f1c1b5e-1b5e-4b5e-8b5e-1b5e1b5e1b5e';

describe('DTOs de reservas', () => {
  describe('PlaceBookingDto', () => {
    it('aceita serviço e data ISO 8601', async () => {
      expect(
        await errorsOf(PlaceBookingDto, {
          serviceId: uuid,
          scheduledAt: '2026-12-01T10:00:00Z',
        }),
      ).toEqual([]);
    });

    it.each([
      ['serviceId que não é uuid', { serviceId: '123' }, 'serviceId'],
      [
        'data em formato livre',
        { scheduledAt: '1 de dezembro' },
        'scheduledAt',
      ],
      [
        'data impossível',
        { scheduledAt: '2026-02-31T10:00:00Z' },
        'scheduledAt',
      ],
      ['data como número', { scheduledAt: 1764583200000 }, 'scheduledAt'],
      ['data em falta', { scheduledAt: undefined }, 'scheduledAt'],
    ])('rejeita %s', async (_name, override, field) => {
      expect(
        await errorsOf(PlaceBookingDto, {
          serviceId: uuid,
          scheduledAt: '2026-12-01T10:00:00Z',
          ...override,
        }),
      ).toContain(field);
    });
  });

  describe('RescheduleBookingDto', () => {
    it('valida a data', async () => {
      expect(
        await errorsOf(RescheduleBookingDto, {
          scheduledAt: '2026-12-01T10:00:00Z',
        }),
      ).toEqual([]);
      expect(await errorsOf(RescheduleBookingDto, {})).toContain('scheduledAt');
      expect(
        await errorsOf(RescheduleBookingDto, { scheduledAt: 'amanhã' }),
      ).toContain('scheduledAt');
    });
  });

  describe('ListBookingsQueryDto', () => {
    it('usa página 1 e 20 por página por defeito', () => {
      expect(plainToInstance(ListBookingsQueryDto, {})).toMatchObject({
        page: 1,
        pageSize: 20,
      });
    });

    it('converte e valida a query string', async () => {
      const ok = plainToInstance(ListBookingsQueryDto, {
        page: '2',
        pageSize: '10',
        status: 'CANCELLED',
      });
      expect(await validate(ok)).toEqual([]);
      expect(ok).toMatchObject({ page: 2, pageSize: 10, status: 'CANCELLED' });
    });

    it.each([
      [{ status: 'ATIVA' }, 'status'],
      [{ page: '0' }, 'page'],
      [{ pageSize: '101' }, 'pageSize'],
    ])('rejeita %j', async (query, field) => {
      expect(await errorsOf(ListBookingsQueryDto, query)).toContain(field);
    });
  });
});
