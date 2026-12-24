import { randomBytes, scrypt, ScryptOptions, timingSafeEqual } from 'crypto';

const KEY_LENGTH = 32;
const COST = 2 ** 15;
const BLOCK_SIZE = 8;

function derive(password: string, salt: Buffer, cost: number, blockSize: number): Promise<Buffer> {
  // scrypt cần 128 * N * r byte bộ nhớ, giới hạn mặc định của Node vừa đủ nên phải nâng lên.
  const options: ScryptOptions = { N: cost, r: blockSize, p: 1, maxmem: 256 * cost * blockSize };
  // Bản bất đồng bộ chạy ở thread khác, không chặn các request khác như scryptSync.
  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFC'), salt, KEY_LENGTH, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** Lưu cả tham số trong chuỗi, để sau này tăng độ khó mà mật khẩu cũ vẫn kiểm tra được. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST, BLOCK_SIZE);
  return ['scrypt', COST, BLOCK_SIZE, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, cost, blockSize, salt, key] = stored.split('$');
  if (scheme !== 'scrypt' || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await derive(password, Buffer.from(salt, 'base64'), +cost, +blockSize);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
