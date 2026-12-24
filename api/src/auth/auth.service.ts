import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DomainError } from '../common/domain-error';
import { User } from '../users/user.entity';
import { CurrentUser } from './auth.decorators';
import { LoginLimiter } from './login-limiter';
import { hashPassword, verifyPassword } from './password';

export const SESSION_SECONDS = 8 * 3600;

@Injectable()
export class AuthService {
  /** Hash giả, để email không tồn tại cũng mất thời gian kiểm tra như email có thật. */
  private readonly dummyHash = hashPassword('khong-phai-mat-khau-cua-ai');

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
    private readonly limiter: LoginLimiter,
  ) {}

  async login(email: string, password: string, ip: string) {
    const normalized = email.trim().toLowerCase();
    const limitKey = `${ip}|${normalized}`;
    if (this.limiter.isBlocked(limitKey)) {
      throw new DomainError('TOO_MANY_ATTEMPTS', 'Sai quá nhiều lần, thử lại sau 15 phút');
    }

    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where({ email: normalized, isActive: true })
      .getOne();
    const matches = await verifyPassword(password, user?.passwordHash ?? (await this.dummyHash));
    if (!user || !matches) {
      this.limiter.recordFailure(limitKey);
      // Cùng một câu cho mọi trường hợp, để không lộ email nào có trong hệ thống (FR-01).
      throw new DomainError('UNAUTHENTICATED', 'Email hoặc mật khẩu không đúng');
    }

    this.limiter.clear(limitKey);
    const token = await this.jwt.signAsync({ sub: user.id }, { expiresIn: SESSION_SECONDS });
    return { token, user: toCurrentUser(user) };
  }

  /** Đọc lại người dùng ở mỗi request, nên khóa tài khoản hoặc đổi vai trò có hiệu lực ngay. */
  async authenticate(token: string | undefined): Promise<CurrentUser> {
    const user = token ? await this.findByToken(token) : null;
    if (!user) throw new DomainError('UNAUTHENTICATED', 'Bạn cần đăng nhập');
    return toCurrentUser(user);
  }

  private async findByToken(token: string): Promise<User | null> {
    const payload = await this.jwt.verifyAsync<{ sub: string }>(token).catch(() => null);
    return payload && this.users.findOneBy({ id: payload.sub, isActive: true });
  }
}

function toCurrentUser({ id, email, fullName, role }: User): CurrentUser {
  return { id, email, fullName, role };
}
