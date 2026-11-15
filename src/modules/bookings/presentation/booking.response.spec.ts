import type { BookingEntity } from '../domain/booking.entity.js';
import { toBookingResponse } from './booking.response.js';

const entity: BookingEntity = {
  id: 'b1',
  clientId: 'c1',
  providerId: 'p1',
  serviceId: 's1',
  serviceName: 'Corte de cabelo',
  priceCents: 10_000,
  status: 'CONFIRMED',
  scheduledAt: new Date('2026-12-01T10:00:00Z'),
  cancelledAt: null,
  completedAt: null,
  idempotencyKey: 'chave-secreta',
  createdAt: new Date('2026-11-15T10:00:00Z'),
  updatedAt: new Date('2026-11-15T10:00:00Z'),
};

describe('toBookingResponse', () => {
  const names = new Map([
    ['c1', 'Ana Silva'],
    ['p1', 'Paulo Barbeiro'],
  ]);

  it('acrescenta o nome do cliente e o do prestador', () => {
    expect(toBookingResponse(entity, names)).toMatchObject({
      clientId: 'c1',
      clientName: 'Ana Silva',
      providerId: 'p1',
      providerName: 'Paulo Barbeiro',
    });
  });

  it('nunca devolve a chave de idempotência', () => {
    expect(toBookingResponse(entity, names)).not.toHaveProperty(
      'idempotencyKey',
    );
  });

  it('devolve exatamente os campos da reserva mais os dois nomes', () => {
    expect(Object.keys(toBookingResponse(entity, names)).sort()).toEqual(
      [
        'cancelledAt',
        'clientId',
        'clientName',
        'completedAt',
        'createdAt',
        'id',
        'priceCents',
        'providerId',
        'providerName',
        'scheduledAt',
        'serviceId',
        'serviceName',
        'status',
        'updatedAt',
      ].sort(),
    );
  });

  it('mantém os restantes campos da reserva', () => {
    expect(toBookingResponse(entity, names)).toMatchObject({
      id: 'b1',
      serviceName: 'Corte de cabelo',
      priceCents: 10_000,
      status: 'CONFIRMED',
    });
  });

  it('sem o nome de uma das partes, devolve texto vazio', () => {
    const r = toBookingResponse(entity, new Map([['c1', 'Ana Silva']]));
    expect(r.clientName).toBe('Ana Silva');
    expect(r.providerName).toBe('');
  });
});
