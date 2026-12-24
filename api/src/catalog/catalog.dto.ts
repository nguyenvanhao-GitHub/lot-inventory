import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { Code, Day, Text } from '../common/validators';

export const MAX_QUANTITY = 1_000_000;

export class SearchQuery {
  @IsOptional()
  @Text(0, 100)
  q?: string;

  /** Mặc định chỉ trả về mục đang dùng. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === 'true' || value === true)
  @IsBoolean()
  includeInactive?: boolean;
}

export class CreateProductDto {
  @Code(64)
  sku: string;

  @Text(1, 200)
  name: string;

  @Text(1, 32)
  unit: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_QUANTITY)
  minStock?: number;
}

/** Không cho sửa SKU và đơn vị: số lượng trong sổ cũ sẽ mang nghĩa khác. */
export class UpdateProductDto {
  @IsOptional()
  @Text(1, 200)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_QUANTITY)
  minStock?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateWarehouseDto {
  @Code(32)
  code: string;

  @Text(1, 120)
  name: string;
}

export class UpdateWarehouseDto {
  @IsOptional()
  @Text(1, 120)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateLotDto {
  @IsUUID()
  productId: string;

  @Code(64)
  lotCode: string;

  /** Bỏ trống nếu hàng không có hạn. */
  @IsOptional()
  @Day()
  expiresOn?: string;
}

export class SearchLotsQuery {
  @IsOptional()
  @Text(0, 100)
  q?: string;

  @IsOptional()
  @IsUUID()
  productId?: string;
}
