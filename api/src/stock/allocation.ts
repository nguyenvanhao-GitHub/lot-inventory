export interface AvailableLot {
  lotId: string;
  lotCode: string;
  expiresOn: string | null;
  available: number;
}

export interface Allocation {
  lines: (AvailableLot & { quantity: number })[];
  /** Số còn thiếu sau khi đã lấy hết các lô. */
  shortage: number;
}

/** Lô có hạn gần nhất trước, lô không có hạn sau cùng (BR-05). */
function byExpiry(a: AvailableLot, b: AvailableLot): number {
  if (a.expiresOn !== b.expiresOn) {
    if (a.expiresOn === null) return 1;
    if (b.expiresOn === null) return -1;
    return a.expiresOn < b.expiresOn ? -1 : 1;
  }
  return a.lotCode < b.lotCode ? -1 : 1;
}

/** Chia số lượng cần xuất cho các lô. Chỉ là gợi ý, không giữ hàng. */
export function allocate(lots: AvailableLot[], needed: number): Allocation {
  let remaining = needed;
  const lines: Allocation['lines'] = [];
  for (const lot of [...lots].sort(byExpiry)) {
    if (remaining === 0) break;
    const quantity = Math.min(lot.available, remaining);
    if (quantity === 0) continue;
    lines.push({ ...lot, quantity });
    remaining -= quantity;
  }
  return { lines, shortage: remaining };
}
