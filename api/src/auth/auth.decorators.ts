import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Request } from 'express';
import { UserRole } from '../users/user.entity';

export interface CurrentUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export type AuthenticatedRequest = Request & { user: CurrentUser };

export const PUBLIC_KEY = 'auth:public';
export const ROLE_KEY = 'auth:role';

/** API không cần đăng nhập. Mặc định mọi API đều cần. */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

/** Chỉ quản lý được dùng. */
export const ManagerOnly = () => SetMetadata(ROLE_KEY, UserRole.MANAGER);

export const User = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
