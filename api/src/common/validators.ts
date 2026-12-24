import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsISO8601, IsString, Length, Matches } from 'class-validator';

/** Bỏ khoảng trắng hai đầu trước khi kiểm tra độ dài. */
export const Text = (min: number, max: number) =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim() : value,
    ),
    IsString(),
    Length(min, max),
  );

/** Mã viết hoa, không dấu, không khoảng trắng: SUA-01, HN, A-2026-01. */
export const Code = (max: number) =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toUpperCase() : value,
    ),
    Matches(/^[A-Z0-9][A-Z0-9._-]*$/, {
      message: 'Mã chỉ gồm chữ, số, dấu chấm, gạch dưới, gạch ngang',
    }),
    Length(1, max),
  );

/** Ngày có thật, dạng YYYY-MM-DD. */
export const Day = () =>
  applyDecorators(Matches(/^\d{4}-\d{2}-\d{2}$/), IsISO8601({ strict: true }));

/** Chuỗi tìm kiếm dùng trong ILIKE: người dùng gõ % hay _ thì tìm đúng ký tự đó. */
export const likePattern = (text: string): string => `%${text.replace(/[\\%_]/g, '\\$&')}%`;
