import { Module } from '@nestjs/common';
import { ServicesModule } from '../services/services.module.js';
import { CancelBooking } from './application/cancel-booking.use-case.js';
import { CompleteBooking } from './application/complete-booking.use-case.js';
import { GetBooking } from './application/get-booking.use-case.js';
import { ListBookings } from './application/list-bookings.use-case.js';
import { PlaceBooking } from './application/place-booking.use-case.js';
import { RescheduleBooking } from './application/reschedule-booking.use-case.js';
import { BookingRepository } from './domain/booking.repository.js';
import { PrismaBookingRepository } from './infrastructure/prisma-booking.repository.js';
import { BookingsController } from './presentation/bookings.controller.js';

@Module({
  imports: [ServicesModule],
  controllers: [BookingsController],
  providers: [
    PlaceBooking,
    CancelBooking,
    CompleteBooking,
    RescheduleBooking,
    GetBooking,
    ListBookings,
    { provide: BookingRepository, useClass: PrismaBookingRepository },
  ],
})
export class BookingsModule {}
