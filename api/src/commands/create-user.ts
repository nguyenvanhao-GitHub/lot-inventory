import { randomBytes } from 'crypto';
import { hashPassword } from '../auth/password';
import { User, UserRole } from '../users/user.entity';
import { runCommand } from './run-command';

/** Tạo tài khoản: npm run user:create -- email "Họ tên" KEEPER|MANAGER */
runCommand(async ({ manager }) => {
  const [email = '', fullName = '', role = ''] = process.argv.slice(2);
  const isRole = Object.values(UserRole).includes(role as UserRole);
  if (!/^\S+@\S+$/.test(email) || !fullName || !isRole) {
    throw new Error('Cách dùng: npm run user:create -- email "Họ tên" KEEPER|MANAGER');
  }
  // Mật khẩu do máy tạo và chỉ hiện một lần, nên không nằm trong lịch sử lệnh.
  const password = randomBytes(12).toString('base64url');
  await manager.save(
    manager.create(User, {
      email: email.toLowerCase(),
      fullName,
      role: role as UserRole,
      passwordHash: await hashPassword(password),
    }),
  );
  console.log(`Đã tạo ${email}. Mật khẩu: ${password}`);
});
