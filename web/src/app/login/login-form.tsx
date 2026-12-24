'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button, ErrorNote, Field } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';

/** Chỉ quay về trang trong web này, không theo địa chỉ của trang khác. */
const safePath = (path: string | null) => (path && /^\/(?![/\\])/.test(path) ? path : '/');

export function LoginForm() {
  const router = useRouter();
  const next = safePath(useSearchParams().get('next'));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const body = { email: form.get('email'), password: form.get('password') };
      await api('/auth/login', { method: 'POST', body });
      router.replace(next);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    // method="post": nếu JavaScript chưa tải xong, mật khẩu cũng không bị đưa lên địa chỉ trang.
    <form method="post" onSubmit={(event) => void submit(event)} className="space-y-4">
      <Field label="Email">
        <input name="email" type="email" autoComplete="username" required className="field" />
      </Field>
      <Field label="Mật khẩu">
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="field"
        />
      </Field>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
      </Button>
    </form>
  );
}
