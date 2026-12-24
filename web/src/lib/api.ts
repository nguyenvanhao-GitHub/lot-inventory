/** Lỗi do API trả về. Giao diện dựa vào `code`, không dựa vào câu chữ. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown[] = [],
  ) {
    super(message);
  }
}

interface Options {
  method?: 'POST' | 'PATCH';
  body?: unknown;
  /** Bắt buộc khi lập phiếu, để gửi lại không tạo phiếu thứ hai. */
  idempotencyKey?: string;
}

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const { method = 'GET', body, idempotencyKey } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const response = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new ApiError(0, 'NETWORK', 'Mất kết nối. Kiểm tra mạng rồi thử lại.');
  if (response.status === 204) return undefined as T;

  const data: unknown = await response.json().catch(() => null);
  if (response.ok && data !== null) return data as T;
  const error = data as { code?: string; message?: string; details?: unknown[] } | null;
  throw new ApiError(
    response.status,
    error?.code ?? 'UNAVAILABLE',
    error?.message ?? 'Máy chủ chưa phản hồi. Thử lại sau ít phút.',
    error?.details,
  );
}

/** Ghép query string, bỏ các giá trị trống. */
export function withQuery(path: string, params: Record<string, string | number | null>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== null && value !== '') query.set(name, String(value));
  }
  return query.size ? `${path}?${query}` : path;
}

export const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Có lỗi ngoài dự kiến. Tải lại trang rồi thử lại.';

/** Không dùng crypto.randomUUID vì hàm đó không có khi mở web qua http trong mạng nội bộ. */
export function newIdempotencyKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
