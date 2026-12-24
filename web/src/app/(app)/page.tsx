'use client';

import Link from 'next/link';
import { useState } from 'react';
import useSWR from 'swr';
import { Shelf } from '@/components/shelf';
import { ButtonLink, Expiry, Field, Loaded, PageTitle } from '@/components/ui';
import { WarehouseSelect } from '@/components/warehouse-select';
import { withQuery } from '@/lib/api';
import { EXPIRING_DAYS, formatNumber } from '@/lib/format';
import type { StockList, StockRow } from '@/lib/types';
import { useDebounced } from '@/lib/use-debounced';

export default function StockPage() {
  const [search, setSearch] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [expiringOnly, setExpiringOnly] = useState(false);
  const q = useDebounced(search.trim());
  const filtered = q !== '' || warehouseId !== '' || expiringOnly;

  const stock = useSWR<StockList>(
    withQuery('/stock', {
      q,
      warehouseId,
      expiringWithin: expiringOnly ? EXPIRING_DAYS : null,
    }),
    { keepPreviousData: true },
  );

  return (
    <>
      <PageTitle
        actions={
          <>
            <ButtonLink href="/phieu/moi?loai=nhap" variant="secondary">
              Nhập kho
            </ButtonLink>
            <ButtonLink href="/phieu/moi?loai=xuat">Xuất kho</ButtonLink>
          </>
        }
      >
        Tồn kho
      </PageTitle>

      <div className="mb-6 grid gap-3 sm:grid-cols-[1fr_14rem] md:grid-cols-[1fr_14rem_auto] md:items-end">
        <Field label="Tìm hàng">
          <input
            type="search"
            className="field"
            placeholder="Tên, SKU hoặc mã lô"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>
        <Field label="Kho">
          <WarehouseSelect value={warehouseId} onChange={setWarehouseId} emptyLabel="Tất cả kho" />
        </Field>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            className="size-5 accent-steel"
            checked={expiringOnly}
            onChange={(event) => setExpiringOnly(event.target.checked)}
          />
          Hết hạn trong {EXPIRING_DAYS} ngày
        </label>
      </div>

      <Loaded
        query={stock}
        isEmpty={({ rows }) => rows.length === 0}
        empty={
          filtered ? (
            'Không có lô nào khớp với bộ lọc.'
          ) : (
            <>
              Kho chưa có hàng.{' '}
              <Link className="link" href="/phieu/moi?loai=nhap">
                Lập phiếu nhập đầu tiên
              </Link>
            </>
          )
        }
      >
        {({ rows, today }) => (
          <ul className="space-y-8">
            {groupByProduct(rows).map((lots) => (
              <ProductStock key={lots[0].productId} lots={lots} now={today} showLow={!filtered} />
            ))}
          </ul>
        )}
      </Loaded>
    </>
  );
}

/** Dữ liệu đã được API sắp theo sản phẩm rồi tới hạn dùng, nên chỉ cần gom lại. */
function groupByProduct(rows: StockRow[]): StockRow[][] {
  return [...Map.groupBy(rows, (row) => row.productId).values()];
}

function ProductStock({
  lots,
  now,
  showLow,
}: {
  lots: StockRow[];
  now: string;
  /** Khi đang lọc, tổng trên màn hình không phải tổng thật nên không so với mức tối thiểu. */
  showLow: boolean;
}) {
  const { productName, sku, unit, minStock } = lots[0];
  const total = lots.reduce((sum, lot) => sum + lot.quantity, 0);
  return (
    <li>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2>
          {productName} <span className="text-sm font-normal text-muted">{sku}</span>
        </h2>
        <p>
          {showLow && total < minStock && (
            <span className="mr-2 bg-marking px-1.5 font-medium">
              Dưới mức {formatNumber(minStock)}
            </span>
          )}
          <strong className="text-lg font-semibold">{formatNumber(total)}</strong> {unit}
        </p>
      </div>
      <Shelf rows={lots} now={now} />
      <ul className="mt-2 grid gap-x-8 text-sm md:grid-cols-2">
        {lots.map((lot) => (
          <li
            key={lot.warehouseId + lot.lotId}
            className="grid grid-cols-[1fr_2.5rem_4rem_8.5rem] items-baseline gap-2 py-1"
          >
            <Link className="link truncate" href={`/lo/${lot.lotId}`}>
              {lot.lotCode}
            </Link>
            <span className="text-muted">{lot.warehouseCode}</span>
            <span className="text-right">{formatNumber(lot.quantity)}</span>
            <span className="text-right">
              <Expiry expiresOn={lot.expiresOn} now={now} />
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
}
