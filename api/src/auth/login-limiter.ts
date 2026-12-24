import { Injectable } from '@nestjs/common';

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;
const MAX_KEYS = 10_000;

/**
 * Chặn dò mật khẩu: 5 lần sai trong 15 phút thì khóa tạm.
 * Lưu trong bộ nhớ nên chỉ đúng khi API chạy một tiến trình. Chạy nhiều tiến trình thì
 * phải chuyển sang nơi lưu chung như Redis.
 */
@Injectable()
export class LoginLimiter {
  private readonly failures = new Map<string, { count: number; resetAt: number }>();

  isBlocked(key: string, now = Date.now()): boolean {
    const entry = this.failures.get(key);
    if (!entry || entry.resetAt <= now) return false;
    return entry.count >= MAX_FAILURES;
  }

  recordFailure(key: string, now = Date.now()): void {
    const entry = this.failures.get(key);
    if (entry && entry.resetAt > now) {
      entry.count += 1;
      return;
    }
    // Giới hạn số khóa để kẻ tấn công không làm đầy bộ nhớ bằng email ngẫu nhiên.
    if (this.failures.size >= MAX_KEYS) {
      const oldest = this.failures.keys().next().value;
      if (oldest !== undefined) this.failures.delete(oldest);
    }
    this.failures.delete(key);
    this.failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
  }

  clear(key: string): void {
    this.failures.delete(key);
  }
}
