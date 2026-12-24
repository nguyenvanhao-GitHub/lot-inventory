'use client';

import Link from 'next/link';
import { useState } from 'react';
import useSWR from 'swr';
import { useUser } from '@/components/app-shell';
import { Button, ButtonLink, Field, Loaded, PageTitle, Table } from '@/components/ui';
import { WarehouseSelect } from '@/components/warehouse-select';
import { withQuery } from '@/lib/api';
import { DOCUMENT_NAME, formatDateTime } from '@/lib/format';
import type { DocumentSummary, Page } from '@/lib/types';

export default function DocumentsPage() {
  const { isManager } = useUser();
  const [filter, setFilter] = useState({ type: '', warehouseId: '', page: 1 });
  const documents = useSWR<Page<DocumentSummary>>(withQuery('/documents', filter), {
    keepPreviousData: true,
  });

  return (
    <>
      <PageTitle
        actions={
          <>
            {isManager && (
              <ButtonLink href="/phieu/moi?loai=huy" variant="secondary">
                Hủy hàng
              </ButtonLink>
            )}
            <ButtonLink href="/phieu/moi?loai=nhap" variant="secondary">
              Nhập kho
            </ButtonLink>
            <ButtonLink href="/phieu/moi?loai=xuat">Xuất kho</ButtonLink>
          </>
        }
      >
        Phiếu
      </PageTitle>

      <div className="mb-5 grid gap-3 sm:max-w-xl sm:grid-cols-2">
        <Field label="Loại phiếu">
          <select
            className="field"
            value={filter.type}
            onChange={(event) => setFilter({ ...filter, type: event.target.value, page: 1 })}
          >
            <option value="">Tất cả</option>
            {Object.entries(DOCUMENT_NAME).map(([type, name]) => (
              <option key={type} value={type}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kho">
          <WarehouseSelect
            value={filter.warehouseId}
            onChange={(warehouseId) => setFilter({ ...filter, warehouseId, page: 1 })}
            emptyLabel="Tất cả kho"
          />
        </Field>
      </div>

      <Loaded
        query={documents}
        isEmpty={({ items }) => items.length === 0}
        empty="Chưa có phiếu nào khớp với bộ lọc."
      >
        {({ items, total, page, pageSize }) => (
          <>
            <Table
              head={
                <>
                  <th>Mã phiếu</th>
                  <th>Loại</th>
                  <th>Kho</th>
                  <th>Người lập</th>
                  <th>Thời gian</th>
                  <th>Ghi chú</th>
                </>
              }
            >
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link className="link" href={`/phieu/${item.id}`}>
                      {item.code}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">
                    {DOCUMENT_NAME[item.type]}
                    {item.reversedByCode && <span className="text-danger">, đã đảo</span>}
                  </td>
                  <td>{item.warehouseCode}</td>
                  <td className="whitespace-nowrap">{item.createdBy}</td>
                  <td className="whitespace-nowrap">{formatDateTime(item.createdAt)}</td>
                  <td className="min-w-40">{item.note}</td>
                </tr>
              ))}
            </Table>
            {total > pageSize && (
              <nav aria-label="Phân trang" className="mt-4 flex items-center gap-4">
                <Button
                  variant="secondary"
                  disabled={page === 1}
                  onClick={() => setFilter({ ...filter, page: page - 1 })}
                >
                  Trang trước
                </Button>
                <span>
                  Trang {page} / {Math.ceil(total / pageSize)}
                </span>
                <Button
                  variant="secondary"
                  disabled={page * pageSize >= total}
                  onClick={() => setFilter({ ...filter, page: page + 1 })}
                >
                  Trang sau
                </Button>
              </nav>
            )}
          </>
        )}
      </Loaded>
    </>
  );
}
