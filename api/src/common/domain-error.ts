import { HttpException } from '@nestjs/common';

/** Bảng mã lỗi nằm trong docs/DAC-TA.md. Client dựa vào mã, không dựa vào câu chữ. */
export const ERROR_STATUS = {
  VALIDATION_FAILED: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  DUPLICATE: 409,
  INSUFFICIENT_STOCK: 409,
  ALREADY_REVERSED: 409,
  IDEMPOTENCY_KEY_REUSED: 409,
  LOT_EXPIRED: 422,
  INACTIVE: 422,
  TOO_MANY_ATTEMPTS: 429,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export class DomainError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details: unknown[] = [],
  ) {
    super({ code, message, details }, ERROR_STATUS[code]);
  }
}
