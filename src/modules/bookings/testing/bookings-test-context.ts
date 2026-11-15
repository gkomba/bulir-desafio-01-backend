import { CreateService } from '../../services/application/create-service.use-case.js';
import { FakeImageStorage } from '../../services/testing/fake-image-storage.js';
import { InMemoryServiceRepository } from '../../services/testing/in-memory-service.repository.js';
import { Role } from '../../users/domain/role.enum.js';
import { InMemoryUserRepository } from '../../users/testing/in-memory-user.repository.js';
import { CancelBooking } from '../application/cancel-booking.use-case.js';
import { CompleteBooking } from '../application/complete-booking.use-case.js';
import { GetBooking } from '../application/get-booking.use-case.js';
import { ListBookings } from '../application/list-bookings.use-case.js';
import {
  PlaceBooking,
  type PlaceBookingInput,
} from '../application/place-booking.use-case.js';
import { RescheduleBooking } from '../application/reschedule-booking.use-case.js';
import { InMemoryBookingRepository } from './in-memory-booking.repository.js';

export const HOUR_MS = 60 * 60 * 1000;
export const inHours = (hours: number): Date =>
  new Date(Date.now() + hours * HOUR_MS);

/** Monta os casos de uso com implementações em memória, sem Nest nem base de dados. */
export function createBookingsContext() {
  const users = new InMemoryUserRepository();
  const services = new InMemoryServiceRepository();
  const bookings = new InMemoryBookingRepository(users);
  const placeBookingUseCase = new PlaceBooking(bookings, services);

  let counter = 0;
  const newUser = async (role: Role, balanceCents = 0) => {
    counter += 1;
    const user = await users.create({
      fullName: `Utilizador ${counter}`,
      nif: role === Role.PROVIDER ? String(100000000 + counter) : null,
      email: `u${counter}@exemplo.com`,
      passwordHash: 'hash',
      role,
    });
    await users.setBalance(user.id, balanceCents);
    return user;
  };

  return {
    users,
    services,
    bookings,
    newClient: (balanceCents = 0) => newUser(Role.CLIENT, balanceCents),
    newProvider: () => newUser(Role.PROVIDER),
    newService: (providerId: string, priceCents = 10_000) =>
      new CreateService(services, new FakeImageStorage()).execute(providerId, {
        name: 'Corte de cabelo',
        description: 'Corte masculino',
        priceCents,
      }),
    /** O caso de uso completo, com `replayed`. */
    placeBookingUseCase,
    /** Atalho para os testes que só querem a reserva criada. */
    placeBooking: {
      execute: async (clientId: string, input: PlaceBookingInput) =>
        (await placeBookingUseCase.execute(clientId, input)).booking,
    },
    cancelBooking: new CancelBooking(bookings),
    completeBooking: new CompleteBooking(bookings),
    rescheduleBooking: new RescheduleBooking(bookings),
    getBooking: new GetBooking(bookings),
    listBookings: new ListBookings(bookings),
  };
}

export type BookingsContext = ReturnType<typeof createBookingsContext>;
