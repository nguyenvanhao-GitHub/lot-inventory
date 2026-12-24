'use client';

import QRCode from 'qrcode';
import useSWR from 'swr';
import { formatDay, lotQrText } from '@/lib/format';
import type { Lot } from '@/lib/types';

/** Nhãn dán lên thùng: mã QR và chữ đọc được khi máy quét hỏng. */
export function LotLabel({ lot }: { lot: Lot }) {
  const { data: svg } = useSWR(['qr', lot.id], () =>
    QRCode.toString(lotQrText(lot.id), { type: 'svg', margin: 2 }),
  );
  return (
    <div className="flex w-full max-w-sm break-inside-avoid items-center gap-3 border border-ink bg-white p-3 text-black">
      {/* SVG do thư viện qrcode tạo từ id của lô, không chứa nội dung người dùng nhập. */}
      <div className="size-28 shrink-0" dangerouslySetInnerHTML={{ __html: svg ?? '' }} />
      <div className="min-w-0">
        <p className="text-xl font-semibold break-words">{lot.lotCode}</p>
        <p className="break-words">{lot.product.name}</p>
        <p className="text-sm">{lot.product.sku}</p>
        <p className="mt-1 font-medium">
          {lot.expiresOn ? `HSD ${formatDay(lot.expiresOn)}` : 'Không có hạn'}
        </p>
      </div>
    </div>
  );
}
