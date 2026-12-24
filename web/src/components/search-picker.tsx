'use client';

import { type ReactNode, useState } from 'react';
import useSWR from 'swr';
import { withQuery } from '@/lib/api';
import { useDebounced } from '@/lib/use-debounced';
import { Field, Loaded } from './ui';

/** Ô tìm kiếm, bấm vào một kết quả để chọn. Dùng cho cả sản phẩm và lô. */
export function SearchPicker<T extends { id: string }>({
  label,
  path,
  placeholder,
  render,
  onPick,
  empty,
}: {
  label: string;
  path: string;
  placeholder: string;
  render: (item: T) => ReactNode;
  onPick: (item: T) => void;
  empty: string;
}) {
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const results = useSWR<T[]>(q ? withQuery(path, { q }) : null, { keepPreviousData: true });

  return (
    <div>
      <Field label={label}>
        <input
          type="search"
          className="field"
          placeholder={placeholder}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          // Enter ở ô tìm kiếm không được gửi cả phiếu.
          onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
        />
      </Field>
      {q && (
        <Loaded query={results} empty={empty}>
          {(items) => (
            <ul className="mt-1 max-h-72 overflow-y-auto border border-line bg-surface">
              {items.map((item) => (
                <li key={item.id} className="border-b border-line last:border-0">
                  <button
                    type="button"
                    className="min-h-11 w-full px-3 py-2 text-left hover:bg-steel-soft"
                    onClick={() => {
                      onPick(item);
                      setSearch('');
                    }}
                  >
                    {render(item)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      )}
    </div>
  );
}
