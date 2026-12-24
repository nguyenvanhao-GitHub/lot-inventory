'use client';

import { type ReactNode, useEffect, useRef } from 'react';

/** Hộp thoại gốc của trình duyệt: tự giữ focus bên trong và đóng bằng phím Esc. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] border-t-4 border-steel bg-surface p-5 text-ink backdrop:bg-ink/50"
    >
      <h2 className="mb-4">{title}</h2>
      {children}
    </dialog>
  );
}
