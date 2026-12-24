'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect } from 'react';
import useSWR, { SWRConfig, useSWRConfig } from 'swr';
import { api, ApiError } from '@/lib/api';
import type { Alert, CurrentUser } from '@/lib/types';
import { Loaded } from './ui';

const UserContext = createContext<CurrentUser | null>(null);

/** Người đang đăng nhập. Chỉ dùng trong các trang nằm trong AppShell. */
export function useUser(): CurrentUser & { isManager: boolean } {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser phải nằm trong AppShell');
  return { ...user, isManager: user.role === 'MANAGER' };
}

const isSignedOut = (error: unknown) =>
  error instanceof ApiError && error.code === 'UNAUTHENTICATED';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    // Bộ nhớ đệm riêng cho từng phiên: đăng xuất rồi vào tài khoản khác không thấy dữ liệu cũ.
    <SWRConfig value={{ fetcher: (path: string) => api(path), provider: () => new Map() }}>
      <SignedInOnly>{children}</SignedInOnly>
    </SWRConfig>
  );
}

function SignedInOnly({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useSWR<CurrentUser>('/auth/me', { shouldRetryOnError: false });
  const signedOut = isSignedOut(me.error);

  useEffect(() => {
    if (signedOut) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, pathname, router]);

  if (signedOut) return null;
  return (
    <Loaded query={me}>
      {(user) => (
        <UserContext value={user}>
          <RecheckSession>
            <Frame>{children}</Frame>
          </RecheckSession>
        </UserContext>
      )}
    </Loaded>
  );
}

/** Phiên hết hạn giữa chừng: lần tải nào bị từ chối thì kiểm tra lại đăng nhập. */
function RecheckSession({ children }: { children: ReactNode }) {
  const { mutate } = useSWRConfig();
  return (
    <SWRConfig
      value={{
        onError: (error, key) => {
          if (isSignedOut(error) && key !== '/auth/me') void mutate('/auth/me');
        },
        shouldRetryOnError: (error) => error instanceof ApiError && error.status === 0,
      }}
    >
      {children}
    </SWRConfig>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useUser();
  const alerts = useSWR<Alert[]>(user.isManager ? '/alerts' : null, { refreshInterval: 60_000 });

  const links = [
    { href: '/', label: 'Tồn kho' },
    { href: '/phieu', label: 'Phiếu' },
    { href: '/danh-muc', label: 'Danh mục' },
    ...(user.isManager ? [{ href: '/bao-cao', label: 'Báo cáo', count: alerts.data?.length }] : []),
  ];
  const isCurrent = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    router.replace('/login');
  };

  return (
    <div className="min-h-dvh pb-20 md:pb-0 print:pb-0">
      <header className="border-b border-line bg-surface print:hidden">
        <div className="mx-auto flex max-w-5xl items-center gap-8 px-4 md:px-6">
          <Link href="/" className="py-3 text-lg font-semibold">
            Kho theo lô
          </Link>
          <nav
            aria-label="Chính"
            className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface md:static md:flex-1 md:gap-6 md:border-0"
          >
            {links.map(({ href, label, count }) => (
              <Link
                key={href}
                href={href}
                aria-current={isCurrent(href) ? 'page' : undefined}
                className="flex min-h-14 flex-1 items-center justify-center gap-1.5 border-t-4 border-transparent px-1 text-sm whitespace-nowrap text-muted aria-[current]:border-steel aria-[current]:font-semibold aria-[current]:text-ink md:flex-none md:border-t-0 md:border-b-4 md:text-base"
              >
                {label}
                {count ? (
                  <span className="rounded-full bg-marking px-2 text-sm font-semibold text-ink">
                    {count}
                    <span className="sr-only"> cảnh báo</span>
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <span className="hidden text-muted sm:inline">{user.fullName}</span>
            <button type="button" className="link min-h-11" onClick={() => void logout()}>
              Đăng xuất
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-8 print:p-0">{children}</main>
    </div>
  );
}
