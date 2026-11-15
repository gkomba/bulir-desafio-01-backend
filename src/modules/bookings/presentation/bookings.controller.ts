import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseFilters,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ACCESS_COOKIE_NAME } from '../../auth/presentation/auth.constants.js';
import type { AuthUser } from '../../auth/domain/auth-user.js';
import { Roles } from '../../auth/presentation/decorators/roles.decorator.js';
import { User } from '../../auth/presentation/decorators/user.decorator.js';
import { parseIdempotencyKey } from '../../../shared/http/idempotency-key.js';
import { Role } from '../../users/domain/role.enum.js';
import { BookingNames } from '../application/booking-names.js';
import { CancelBooking } from '../application/cancel-booking.use-case.js';
import { CompleteBooking } from '../application/complete-booking.use-case.js';
import { GetBooking } from '../application/get-booking.use-case.js';
import { ListBookings } from '../application/list-bookings.use-case.js';
import { PlaceBooking } from '../application/place-booking.use-case.js';
import { RescheduleBooking } from '../application/reschedule-booking.use-case.js';
import type { BookingEntity } from '../domain/booking.entity.js';
import { type BookingResponse, toBookingResponse } from './booking.response.js';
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
    private readonly names: BookingNames,
  ) {}

  @ApiOperation({
    summary: 'Cria uma reserva e move o saldo',
    description:
      'Com `Idempotency-Key`, repetir o pedido devolve a mesma reserva (200, com `Idempotent-Replayed: true`) sem cobrar outra vez. A mesma chave com outro serviço ou data devolve 409.',
  })
  @ApiHeader({ name: 'Idempotency-Key', required: false })
  @Roles(Role.CLIENT)
  @Post()
  async place(
    @User('id') clientId: string,
    @Body() dto: PlaceBookingDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<BookingResponse> {
    const { booking, replayed } = await this.placeBooking.execute(clientId, {
      serviceId: dto.serviceId,
      scheduledAt: new Date(dto.scheduledAt),
      idempotencyKey: parseIdempotencyKey(idempotencyKey),
    });
    if (replayed) {
      res.status(HttpStatus.OK).setHeader('Idempotent-Replayed', 'true');
    }
    return this.present(booking);
  }

  @Get()
  async list(@User() actor: AuthUser, @Query() query: ListBookingsQueryDto) {
    const page = await this.listBookings.execute(actor, query);
    const names = await this.names.of(page.items);
    return {
      ...page,
      items: page.items.map((b) => toBookingResponse(b, names)),
    };
  }

  @Get(':id')
  async get(
    @User() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingResponse> {
    return this.present(await this.getBooking.execute(actor, id));
  }

  @Roles(Role.CLIENT)
  @Patch(':id')
  async reschedule(
    @User('id') clientId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleBookingDto,
  ): Promise<BookingResponse> {
    return this.present(
      await this.rescheduleBooking.execute(
        clientId,
        id,
        new Date(dto.scheduledAt),
      ),
    );
  }

  @Roles(Role.CLIENT)
  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  async cancel(
    @User('id') clientId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingResponse> {
    return this.present(await this.cancelBooking.execute(clientId, id));
  }

  @Roles(Role.PROVIDER)
  @HttpCode(HttpStatus.OK)
  @Post(':id/complete')
  async complete(
    @User('id') providerId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BookingResponse> {
    return this.present(await this.completeBooking.execute(providerId, id));
  }

  private async present(booking: BookingEntity): Promise<BookingResponse> {
    return toBookingResponse(booking, await this.names.of([booking]));
  }
}
