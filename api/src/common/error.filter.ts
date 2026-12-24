import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';
import { DomainError, ERROR_STATUS, ErrorCode } from './domain-error';
import { violatedUnique } from './postgres-error';

interface ErrorBody {
  code: string;
  message: string;
  details: unknown[];
}

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
};

/** Mọi lỗi đều trả về cùng một dạng { code, message, details }. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.describe(error);
    // Lỗi lạ chỉ ghi vào log, không gửi chi tiết bên trong cho client.
    if (status >= 500) this.logger.error(error instanceof Error ? error.stack : String(error));
    response.status(status).json(body);
  }

  private describe(error: unknown): { status: number; body: ErrorBody } {
    if (error instanceof DomainError) {
      const { code, message, details } = error;
      return { status: ERROR_STATUS[code], body: { code, message, details } };
    }
    if (violatedUnique(error) !== null) {
      return { status: 409, body: { code: 'DUPLICATE', message: 'Mã đã tồn tại', details: [] } };
    }
    if (error instanceof HttpException && error.getStatus() < 500) {
      const status = error.getStatus();
      const raw = error.getResponse() as string | { message?: string | string[] };
      const message = typeof raw === 'string' ? raw : raw.message;
      return {
        status,
        body: {
          code: CODE_BY_STATUS[status] ?? 'REQUEST_FAILED',
          message: Array.isArray(message) ? 'Dữ liệu không hợp lệ' : (message ?? error.message),
          details: Array.isArray(message) ? message : [],
        },
      };
    }
    const status = error instanceof HttpException ? error.getStatus() : 500;
    return { status, body: { code: 'INTERNAL_ERROR', message: 'Lỗi hệ thống', details: [] } };
  }
}
