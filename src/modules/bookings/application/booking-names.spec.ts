import { Role } from '../../users/domain/role.enum.js';
import { InMemoryUserRepository } from '../../users/testing/in-memory-user.repository.js';
import type { BookingEntity } from '../domain/booking.entity.js';
import { BookingNames } from './booking-names.js';

const booking = (clientId: string, providerId: string): BookingEntity =>
  ({ clientId, providerId }) as BookingEntity;

describe('BookingNames', () => {
  let users: InMemoryUserRepository;
  let names: BookingNames;
  let ana: string;
  let paulo: string;
  let marta: string;

  const create = async (fullName: string, role: Role, nif: string | null) =>
    (
      await users.create({
        fullName,
        nif,
        email: `${fullName}@exemplo.com`.toLowerCase(),
        passwordHash: 'hash',
        role,
      })
    ).id;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    names = new BookingNames(users);
    ana = await create('Ana Silva', Role.CLIENT, null);
    paulo = await create('Paulo Barbeiro', Role.PROVIDER, '123456789');
    marta = await create('Marta Beleza', Role.PROVIDER, '987654321');
  });

  it('devolve o nome do cliente e o do prestador de uma reserva', async () => {
    const map = await names.of([booking(ana, paulo)]);
    expect(map.get(ana)).toBe('Ana Silva');
    expect(map.get(paulo)).toBe('Paulo Barbeiro');
  });

  it('resolve os nomes de várias reservas de uma só vez, sem repetir utilizadores', async () => {
    const spy = vi.spyOn(users, 'findByIds');
    const map = await names.of([
      booking(ana, paulo),
      booking(ana, marta),
      booking(ana, paulo),
    ]);
    expect(spy).toHaveBeenCalledTimes(1);
    expect([...(spy.mock.calls[0]?.[0] ?? [])].sort()).toEqual(
      [ana, paulo, marta].sort(),
    );
    expect(map.size).toBe(3);
  });

  it('sem reservas, não consulta os utilizadores', async () => {
    const spy = vi.spyOn(users, 'findByIds');
    expect((await names.of([])).size).toBe(0);
    expect(spy).not.toHaveBeenCalled();
  });

  it('só devolve os utilizadores das reservas pedidas', async () => {
    const map = await names.of([booking(ana, paulo)]);
    expect(map.has(marta)).toBe(false);
  });

  it('um utilizador que não existe fica de fora do mapa', async () => {
    const map = await names.of([booking(ana, 'id-que-nao-existe')]);
    expect(map.get(ana)).toBe('Ana Silva');
    expect(map.has('id-que-nao-existe')).toBe(false);
  });
});
