import { existsSync } from 'fs';

if (existsSync('.env')) process.loadEnvFile('.env');

/** Dừng ngay khi thiếu cấu hình, thay vì lỗi ở request đầu tiên. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường ${name}. Xem .env.example.`);
  return value;
}

export const isProduction = (): boolean => process.env.NODE_ENV === 'production';

/** Khóa ký phiên. Production từ chối khóa ngắn và khóa mẫu trong .env.example. */
export function jwtSecret(): string {
  const secret = requireEnv('JWT_SECRET');
  if (isProduction() && (secret.length < 32 || secret.startsWith('chi-dung-khi-phat-trien'))) {
    throw new Error('JWT_SECRET trên production phải là chuỗi ngẫu nhiên từ 32 ký tự');
  }
  return secret;
}
