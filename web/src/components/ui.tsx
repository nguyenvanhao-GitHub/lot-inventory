import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { errorMessage } from '@/lib/api';
import { expiryText, freshness } from '@/lib/format';

const BUTTON = {
  primary: 'bg-steel text-white hover:bg-steel-dark',
  secondary: 'border border-muted bg-surface hover:bg-steel-soft',
  danger: 'bg-danger text-white hover:brightness-90',
};
type Variant = keyof typeof BUTTON;

const buttonClass = (variant: Variant) =>
  `inline-flex min-h-11 items-center justify-center rounded-sm px-4 py-2 font-medium disabled:opacity-60 ${BUTTON[variant]}`;

export function Button({
  variant = 'primary',
  type = 'button',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type={type} className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export function ButtonLink({
  href,
  variant = 'primary',
  children,
}: {
  href: string;
  variant?: Variant;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant)}>
      {children}
    </Link>
  );
}

export function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  );
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1>{children}</h1>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="border-l-4 border-danger bg-danger-soft px-4 py-3">
      {children}
    </div>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="border-l-4 border-marking bg-surface px-4 py-3">
      {children}
    </div>
  );
}

interface Query<T> {
  data?: T;
  error?: unknown;
  mutate: () => unknown;
}

/** Bốn trạng thái của một lần tải dữ liệu: đang tải, lỗi, trống và có dữ liệu. */
export function Loaded<T>({
  query: { data, error, mutate },
  empty,
  isEmpty = (value) => Array.isArray(value) && value.length === 0,
  children,
}: {
  query: Query<T>;
  empty?: ReactNode;
  isEmpty?: (data: T) => boolean;
  children: (data: T) => ReactNode;
}) {
  // Còn dữ liệu cũ thì vẫn hiện, kèm thông báo, để người dùng không mất màn hình đang xem.
  const failure = error !== undefined && (
    <ErrorNote>
      <p>{errorMessage(error)}</p>
      <button type="button" className="link mt-1" onClick={() => mutate()}>
        Tải lại
      </button>
    </ErrorNote>
  );
  if (data === undefined) {
    return (
      failure || (
        <p role="status" className="py-10 text-muted">
          Đang tải...
        </p>
      )
    );
  }
  return (
    <>
      {failure}
      {empty && isEmpty(data) ? <div className="py-10 text-muted">{empty}</div> : children(data)}
    </>
  );
}

const EXPIRY_CLASS = {
  ok: '',
  expiring: 'bg-marking px-1.5 font-medium',
  expired: 'bg-danger px-1.5 font-medium text-white',
};

export function Expiry({ expiresOn, now }: { expiresOn: string | null; now: string }) {
  return (
    <span className={`whitespace-nowrap ${EXPIRY_CLASS[freshness(expiresOn, now)]}`}>
      {expiryText(expiresOn, now)}
    </span>
  );
}

/** Bảng cuộn ngang trong khung riêng, nên trang không bị tràn trên điện thoại. */
export function Table({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="relative overflow-x-auto border border-line bg-surface">
      <table className="w-full border-collapse text-left tabular-nums [&_td]:border-t [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2.5 [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-muted">
        <thead>
          <tr>{head}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
