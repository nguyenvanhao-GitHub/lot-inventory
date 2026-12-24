/** Ngày nghiệp vụ tính theo giờ Việt Nam (BR-06), dù server chạy ở múi giờ nào. */
export const BUSINESS_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Trả về YYYY-MM-DD. */
export function businessDay(at = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
