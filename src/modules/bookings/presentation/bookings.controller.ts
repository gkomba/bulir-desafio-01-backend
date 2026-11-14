import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { ACCESS_COOKIE_NAME } from '../../auth/presentation/auth.constants.js';
import type { AuthUser } from '../../auth/domain/auth-user.js';
import { Roles } from '../../auth/presentation/decorators/roles.decorator.js';
import { User } from '../../auth/presentation/decorators/user.decorator.js';
import { Role } from '../../users/domain/role.enum.js';
import { CancelBooking } from '../application/cancel-booking.use-case.js';
import { CompleteBooking } from '../application/complete-booking.use-case.js';
import { GetBooking } from '../application/get-booking.use-case.js';
import { ListBookings } from '../application/list-bookings.use-case.js';
import { PlaceBooking } from '../application/place-booking.use-case.js';
import { RescheduleBooking } from '../application/reschedule-booking.use-case.js';
import type { BookingEntity } from '../domain/booking.entity.js';
import type { BookingPage } from '../domain/booking.repository.js';
import { BookingsExceptionFilter } from './bookings-exception.filter.js';
import { ListBookingsQueryDto } from './dto/list-bookings.query.js';
import { PlaceBookingDto } from './dto/place-booking.dto.js';
import { RescheduleBookingDto } from './dto/reschedule-booking.dto.js';

@ApiTags('bookings')
@ApiCookieAuth(ACCESS_COOKIE_NAME)
@UseFilters(BookingsExceptionFilter)
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly placeBooking: PlaceBooking,
    private readonly cancelBooking: CancelBooking,
    private readonly completeBooking: CompleteBooking,
    private readonly rescheduleBooking: RescheduleBooking,
    private readonly getBooking: GetBooking,
    private readonly listBookings: ListBookings,
  ) {}

  @Roles(Role.CLIENT)
  @Post()
  place(
    @User('id') clientId: string,
    @Body() dto: PlaceBookingDto,
  ): Promise<BookingEntity> {
    return this.placeBooking.execute(clientId, {
      serviceId: dto.serviceId,
      scheduledAt: new Date(dto.scheduledAt),
    });
  }

  @Get()
  list(
    @User() actor: AuthUser,
    @Query() query: ListBookingsQueryDto,
  ): Promise<BookingPage> {
    return this.listBookings.execute(actor, query);
  }

  @Get(':id')
  get(
    @User() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingEntity> {
    return this.getBooking.execute(actor, id);
  }

  @Roles(Role.CLIENT)
  @Patch(':id')
  reschedule(
    @User('id') clientId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleBookingDto,
  ): Promise<BookingEntity> {
    return this.rescheduleBooking.execute(
      clientId,
      id,
      new Date(dto.scheduledAt),
    );
  }

  @Roles(Role.CLIENT)
  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  cancel(
    @User('id') clientId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingEntity> {
    return this.cancelBooking.execute(clientId, id);
  }

  @Roles(Role.PROVIDER)
  @HttpCode(HttpStatus.OK)
  @Post(':id/complete')
  complete(
    @User('id') providerId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingEntity> {
    return this.completeBooking.execute(providerId, id);
  }
}
