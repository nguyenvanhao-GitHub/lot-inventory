'use client';

import Link from 'next/link';
import { useState } from 'react';
import useSWR from 'swr';
import { useUser } from '@/components/app-shell';
import { Button, Field, Loaded, Notice, Table } from '@/components/ui';
import { WarehouseSelect } from '@/components/warehouse-select';
import { withQuery } from '@/lib/api';
import { formatDateTime, formatNumber, today } from '@/lib/format';
import type { Alert, Mismatch, StockFlow } from '@/lib/types';

export default function ReportsPage() {
  const { isManager } = useUser();
  if (!isManager) return <p>Chỉ quản lý xem được báo cáo.</p>;
  return (
    <>
      <h1 className="mb-6">Báo cáo</h1>
      <div className="space-y-10">
        <LowStock />
        <Flow />
        <Reconciliation />
      </div>
    </>
  );
}

function LowStock() {
  const alerts = useSWR<Alert[]>('/alerts');
  return (
    <section>
      <h2 className="mb-3">Hàng dưới mức tối thiểu</h2>
      <Loaded query={alerts} empty="Không có sản phẩm nào dưới mức tối thiểu.">
        {(items) => (
          <Table
            head={
              <>
                <th>Sản phẩm</th>
                <th className="text-right">Còn</th>
                <th className="text-right">Mức tối thiểu</th>
                <th>Báo từ lúc</th>
              </>
            }
          >
            {items.map((item) => (
              <tr key={item.id}>
                <td className="min-w-44">{item.productName}</td>
                <td className="text-right font-medium whitespace-nowrap">
                  {formatNumber(item.total)} {item.unit}
                </td>
                <td className="text-right">{formatNumber(item.minStock)}</td>
                <td className="whitespace-nowrap">{formatDateTime(item.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Loaded>
    </section>
  );
}

function Flow() {
  const [from, setFrom] = useState(() => `${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [warehouseId, setWarehouseId] = useState('');
  const ready = from !== '' && to !== '' && from <= to;
  const flow = useSWR<StockFlow>(
    ready ? withQuery('/reports/stock-flow', { from, to, warehouseId }) : null,
    { keepPreviousData: true },
  );

  return (
    <section>
      <h2 className="mb-3">Nhập, xuất, tồn</h2>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-2xl sm:grid-cols-3">
        <Field label="Từ ngày">
          <input
            type="date"
            className="field"
            value={from}
            max={to}
            onChange={(event) => setFrom(event.target.value)}
          />
        </Field>
        <Field label="Đến hết ngày">
          <input
            type="date"
            className="field"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
          />
        </Field>
        <Field label="Kho" className="col-span-2 sm:col-span-1">
          <WarehouseSelect value={warehouseId} onChange={setWarehouseId} emptyLabel="Tất cả kho" />
        </Field>
      </div>
      {!ready ? (
        <p>Chọn ngày bắt đầu không sau ngày kết thúc.</p>
      ) : (
        <Loaded
          query={flow}
          isEmpty={({ rows, pendingDocuments }) => rows.length === 0 && pendingDocuments === 0}
          empty="Chưa có nhập xuất nào tính đến ngày này."
        >
          {({ rows, pendingDocuments }) => (
            <div className="space-y-3">
              {pendingDocuments > 0 && (
                <Notice>
                  Còn {formatNumber(pendingDocuments)} phiếu mới chưa được cộng vào báo cáo. Tải lại
                  sau ít phút, nếu số này không giảm thì tiến trình worker đang dừng.
                </Notice>
              )}
              <Table
                head={
                  <>
                    <th>Sản phẩm</th>
                    <th className="text-right">Tồn đầu</th>
                    <th className="text-right">Vào kho</th>
                    <th className="text-right">Ra kho</th>
                    <th className="text-right">Tồn cuối</th>
                  </>
                }
              >
                {rows.map((row) => (
                  <tr key={row.productId}>
                    <td className="min-w-40">
                      {row.productName} <span className="text-sm text-muted">{row.unit}</span>
                    </td>
                    <td className="text-right">{formatNumber(row.opening)}</td>
                    <td className="text-right">{formatNumber(row.received)}</td>
                    <td className="text-right">{formatNumber(row.issued)}</td>
                    <td className="text-right font-medium">{formatNumber(row.closing)}</td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
        </Loaded>
      )}
    </section>
  );
}

function Reconciliation() {
  const [started, setStarted] = useState(false);
  const result = useSWR<Mismatch[]>(started ? '/reports/reconciliation' : null, {
    revalidateOnFocus: false,
  });
  return (
    <section>
      <h2 className="mb-1">Đối soát sổ với tồn</h2>
      <p className="mb-3 text-muted">
        Cộng lại toàn bộ sổ của từng lô rồi so với số tồn đang dùng. Hai số phải luôn bằng nhau.
      </p>
      <Button
        variant="secondary"
        disabled={result.isValidating}
        onClick={() => (started ? void result.mutate() : setStarted(true))}
      >
        {result.isValidating ? 'Đang đối soát...' : 'Đối soát'}
      </Button>
      {started && (
        <div className="mt-4">
          <Loaded query={result} empty="Sổ và tồn khớp nhau ở mọi lô.">
            {(items) => (
              <Table
                head={
                  <>
                    <th>Kho</th>
                    <th>Lô</th>
                    <th>Sản phẩm</th>
                    <th className="text-right">Tồn đang dùng</th>
                    <th className="text-right">Tổng sổ</th>
                  </>
                }
              >
                {items.map((item) => (
                  <tr key={item.warehouseCode + item.lotId}>
                    <td>{item.warehouseCode}</td>
                    <td>
                      <Link className="link" href={`/lo/${item.lotId}`}>
                        {item.lotCode}
                      </Link>
                    </td>
                    <td>{item.productName}</td>
                    <td className="text-right">{formatNumber(item.balance)}</td>
                    <td className="text-right">{formatNumber(item.ledger)}</td>
                  </tr>
                ))}
              </Table>
            )}
          </Loaded>
        </div>
      )}
    </section>
  );
}
