'use client';

import useSWR from 'swr';
import { withQuery } from '@/lib/api';
import { expiryText, formatNumber, freshness } from '@/lib/format';
import type { Lot, StockList } from '@/lib/types';

/** Số còn trong kho của một lô, và nhắc nếu còn lô khác hết hạn sớm hơn chưa dùng hết. */
export function LineStock({
  lot,
  warehouseId,
  quantities,
  warnEarlier,
}: {
  lot: Lot;
  warehouseId: string;
  /** Số lượng đang nhập trong phiếu, theo id của lô. */
  quantities: Map<string, number>;
  warnEarlier: boolean;
}) {
  const path = withQuery('/stock', { warehouseId, productId: lot.product.id });
  const { data } = useSWR<StockList>(path);
  if (!data) return null;

  const available = data.rows.find((row) => row.lotId === lot.id)?.quantity ?? 0;
  const earlier = data.rows.find(
    (row) =>
      row.expiresOn !== null &&
      (lot.expiresOn === null || row.expiresOn < lot.expiresOn) &&
      freshness(row.expiresOn, data.today) !== 'expired' &&
      (quantities.get(row.lotId) ?? 0) < row.quantity,
  );
  return (
    <>
      <p className="text-sm text-muted">
        Kho còn {formatNumber(available)} {lot.product.unit}
      </p>
      {warnEarlier && earlier && (
        <p className="mt-1 border-l-4 border-marking pl-2 text-sm">
          Nên xuất lô {earlier.lotCode} trước:{' '}
          {expiryText(earlier.expiresOn, data.today).toLowerCase()}, còn{' '}
          {formatNumber(earlier.quantity)}.
        </p>
      )}
    </>
  );
}
