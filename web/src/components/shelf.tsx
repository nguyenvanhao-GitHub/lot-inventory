import Link from 'next/link';
import { expiryText, formatNumber, type Freshness, freshness } from '@/lib/format';
import type { StockRow } from '@/lib/types';

const BOX: Record<Freshness, string> = {
  ok: 'bg-steel-soft',
  expiring: 'bg-marking',
  expired: 'expired-box',
};

/**
 * Các lô của một sản phẩm xếp trên kệ: rộng theo số lượng, từ trái sang phải theo hạn dùng.
 * Lô ngoài cùng bên trái là lô phải xuất trước.
 */
export function Shelf({ rows, now }: { rows: StockRow[]; now: string }) {
  return (
    <div className="flex items-end gap-px border-x-4 border-b-4 border-ink pt-2">
      {rows.map((row) => (
        <Link
          key={row.warehouseId + row.lotId}
          href={`/lo/${row.lotId}`}
          title={`Lô ${row.lotCode}, kho ${row.warehouseCode}: ${formatNumber(row.quantity)} ${row.unit}. ${expiryText(row.expiresOn, now)}`}
          aria-label={`Lô ${row.lotCode}, kho ${row.warehouseCode}, ${formatNumber(row.quantity)} ${row.unit}`}
          style={{ flexGrow: row.quantity }}
          className={`@container h-12 min-w-2 basis-0 overflow-hidden px-2 py-1 text-sm leading-5 whitespace-nowrap hover:brightness-95 ${BOX[freshness(row.expiresOn, now)]}`}
        >
          {/* Hộp quá hẹp thì bỏ chữ, danh sách bên dưới kệ vẫn ghi đủ. */}
          <span className="hidden font-medium @min-[3.25rem]:block">{row.lotCode}</span>
          <span className="hidden @min-[3.25rem]:block">{formatNumber(row.quantity)}</span>
        </Link>
      ))}
    </div>
  );
}
