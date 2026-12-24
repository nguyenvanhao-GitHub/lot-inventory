import { LoginLimiter } from './login-limiter';

describe('LoginLimiter', () => {
  it('khóa sau 5 lần sai và mở lại sau 15 phút', () => {
    const limiter = new LoginLimiter();
    for (let i = 0; i < 4; i++) limiter.recordFailure('a', 0);
    expect(limiter.isBlocked('a', 0)).toBe(false);
    limiter.recordFailure('a', 0);
    expect(limiter.isBlocked('a', 14 * 60_000)).toBe(true);
    expect(limiter.isBlocked('b', 0)).toBe(false);
    expect(limiter.isBlocked('a', 15 * 60_000)).toBe(false);
  });

  it('đăng nhập đúng thì đếm lại từ đầu', () => {
    const limiter = new LoginLimiter();
    for (let i = 0; i < 5; i++) limiter.recordFailure('a', 0);
    limiter.clear('a');
    expect(limiter.isBlocked('a', 0)).toBe(false);
  });
});
