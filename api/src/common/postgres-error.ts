import { QueryFailedError } from 'typeorm';

interface PostgresError {
  code?: string;
  constraint?: string;
}

/** Tên ràng buộc UNIQUE bị vi phạm, hoặc null nếu là lỗi khác. */
export function violatedUnique(error: unknown): string | null {
  if (!(error instanceof QueryFailedError)) return null;
  const { code, constraint } = error.driverError as PostgresError;
  return code === '23505' ? (constraint ?? '') : null;
}

/** Lỗi do mất kết nối hoặc database đang khởi động lại: thử lại sau thì có thể được. */
export function isConnectionError(error: unknown): boolean {
  const source = error instanceof QueryFailedError ? (error.driverError as unknown) : error;
  const { code, message } = (source ?? {}) as { code?: string; message?: string };
  if (code && (/^(08|57P)/.test(code) || /^E(CONN|PIPE|TIMEDOUT|HOSTUNREACH)/.test(code)))
    return true;
  return /connection terminated|timeout exceeded when trying to connect/i.test(message ?? '');
}
