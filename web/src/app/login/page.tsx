import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Đăng nhập' };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm border-t-4 border-steel bg-surface p-6">
        <h1 className="mb-1">Kho theo lô</h1>
        <p className="mb-6 text-muted">Đăng nhập bằng tài khoản quản lý cấp cho bạn.</p>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
