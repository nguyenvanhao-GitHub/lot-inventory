import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DomainError } from '../common/domain-error';
import { UserRole } from '../users/user.entity';
import { AuthenticatedRequest, PUBLIC_KEY, ROLE_KEY } from './auth.decorators';
import { AuthService } from './auth.service';

export const SESSION_COOKIE = 'session';

/** Áp dụng cho mọi API. Quên đánh dấu thì API bị khóa, không phải bị hở. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const cookies = request.cookies as Record<string, string | undefined>;
    request.user = await this.auth.authenticate(cookies[SESSION_COOKIE]);

    const role = this.reflector.getAllAndOverride<UserRole | undefined>(ROLE_KEY, targets);
    if (role && request.user.role !== role) {
      throw new DomainError('FORBIDDEN', 'Chỉ quản lý được làm việc này');
    }
    return true;
  }
}
