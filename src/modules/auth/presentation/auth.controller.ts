import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseFilters,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ForgotPassword } from '../application/forgot-password.use-case.js';
import { GetProfile } from '../application/get-profile.use-case.js';
import { LoginUser } from '../application/login-user.use-case.js';
import { LogoutUser } from '../application/logout-user.use-case.js';
import type { PublicUser } from '../application/public-user.js';
import { RefreshSession } from '../application/refresh-session.use-case.js';
import { RegisterUser } from '../application/register-user.use-case.js';
import { ResetPassword } from '../application/reset-password.use-case.js';
import { AuthExceptionFilter } from './auth-exception.filter.js';
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from './auth.constants.js';
import { clearAuthCookies, setAuthCookies } from './auth.cookies.js';
import { Public } from './decorators/public.decorator.js';
import { User } from './decorators/user.decorator.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

@ApiTags('auth')
@UseFilters(AuthExceptionFilter)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerUser: RegisterUser,
    private readonly loginUser: LoginUser,
    private readonly refreshSession: RefreshSession,
    private readonly logoutUser: LogoutUser,
    private readonly forgotPassword: ForgotPassword,
    private readonly resetPassword: ResetPassword,
    private readonly getProfile: GetProfile,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.registerUser.execute(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicUser> {
    const { tokens, user } = await this.loginUser.execute(dto);
    setAuthCookies(res, tokens, this.isProduction());
    return user;
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    try {
      const tokens = await this.refreshSession.execute(
        req.cookies?.[REFRESH_COOKIE_NAME],
      );
      setAuthCookies(res, tokens, this.isProduction());
    } catch (error) {
      clearAuthCookies(res, this.isProduction());
      throw error;
    }
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.ACCEPTED)
  @Post('forgot-password')
  async forgot(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.forgotPassword.execute(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('reset-password')
  async reset(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.resetPassword.execute(dto);
  }

  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.logoutUser.execute(req.cookies?.[REFRESH_COOKIE_NAME]);
    clearAuthCookies(res, this.isProduction());
  }

  @ApiCookieAuth(ACCESS_COOKIE_NAME)
  @Get('me')
  me(@User('id') userId: string): Promise<PublicUser> {
    return this.getProfile.execute(userId);
  }

  private isProduction(): boolean {
    return this.config.get('NODE_ENV') === 'production';
  }
}
