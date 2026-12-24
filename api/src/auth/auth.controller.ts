import { Body, Controller, Get, HttpCode, Ip, Post, Res } from '@nestjs/common';
import { IsEmail, IsString, Length } from 'class-validator';
import { CookieOptions, Response } from 'express';
import { isProduction } from '../config/env';
import { CurrentUser, Public, User } from './auth.decorators';
import { SESSION_COOKIE } from './auth.guard';
import { AuthService, SESSION_SECONDS } from './auth.service';

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @Length(1, 128)
  password: string;
}

/** httpOnly: JavaScript không đọc được. sameSite lax: trang khác không gửi kèm được khi POST. */
const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: isProduction(),
  path: '/',
});

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { token, user } = await this.auth.login(body.email, body.password, ip);
    response.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_SECONDS * 1000 });
    return user;
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) response: Response): void {
    response.clearCookie(SESSION_COOKIE, cookieOptions());
  }

  @Get('me')
  me(@User() user: CurrentUser) {
    return user;
  }
}
