import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_QUANTITY } from '../catalog/catalog.dto';
import { Text } from '../common/validators';
import { DocumentType } from './stock-document.entity';

export class StockLineDto {
  @IsUUID()
  lotId: string;

  @IsInt()
  @Min(1)
  @Max(MAX_QUANTITY)
  quantity: number;
}

export class PostStockDto {
  @IsUUID()
  warehouseId: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => StockLineDto)
  lines: StockLineDto[];

  @IsOptional()
  @Text(0, 500)
  note?: string;
}

export class ReverseDto {
  @IsOptional()
  @Text(0, 500)
  note?: string;
}

export class StockQuery {
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @Text(0, 100)
  q?: string;

  /** Chỉ lấy lô còn tối đa bấy nhiêu ngày, gồm cả lô đã hết hạn (FR-13). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  expiringWithin?: number;
}

export class SuggestionQuery {
  @IsUUID()
  warehouseId: string;

  @IsUUID()
  productId: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_QUANTITY)
  quantity: number;
}

export class DocumentsQuery {
  @IsOptional()
  @IsEnum(DocumentType)
  type?: DocumentType;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;
}
