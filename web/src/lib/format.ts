import type { DocumentType } from './types';

const TIME_ZONE = 'Asia/Ho_Chi_Minh';
/** Lô còn tối đa bấy nhiêu ngày được tô vàng. */
export const EXPIRING_DAYS = 30;

const number = new Intl.NumberFormat('vi-VN');
const signed = new Intl.NumberFormat('vi-VN', { signDisplay: 'exceptZero' });
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatNumber = (value: number): string => number.format(value);
export const formatSigned = (value: number): string => signed.format(value);
export const formatDateTime = (iso: string): string => dateTime.format(new Date(iso));

/** 2027-01-09 → 09/01/2027. Cắt chuỗi để không bị lệch ngày do múi giờ. */
export const formatDay = (day: string): string => day.split('-').reverse().join('/');

/** Hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD. */
export const today = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export type Freshness = 'ok' | 'expiring' | 'expired';

export function freshness(expiresOn: string | null, now: string): Freshness {
  if (expiresOn === null) return 'ok';
  const left = daysBetween(now, expiresOn);
  if (left < 0) return 'expired';
  return left <= EXPIRING_DAYS ? 'expiring' : 'ok';
}

export function expiryText(expiresOn: string | null, now: string): string {
  if (expiresOn === null) return 'Không có hạn';
  const left = daysBetween(now, expiresOn);
  if (left < 0) return `Quá hạn ${-left} ngày`;
  if (left === 0) return 'Hết hạn hôm nay';
  return left <= 90 ? `Còn ${left} ngày` : `Hạn ${formatDay(expiresOn)}`;
}

export const DOCUMENT_NAME: Record<DocumentType, string> = {
  RECEIPT: 'Phiếu nhập',
  ISSUE: 'Phiếu xuất',
  DISPOSAL: 'Phiếu hủy',
  REVERSAL: 'Phiếu đảo',
};

/** Nội dung mã QR trên nhãn lô. */
export const lotQrText = (lotId: string): string => `LOT:${lotId}`;

export function parseLotQr(text: string): string | null {
  return /^LOT:([0-9a-f-]{36})$/i.exec(text.trim())?.[1] ?? null;
}
