import { DocumentType } from './stock-document.entity';

export interface StockLine {
  lotId: string;
  /** Số nguyên dương (BR-09). */
  quantity: number;
}

export interface PostInput {
  warehouseId: string;
  lines: StockLine[];
  note?: string;
  /** Người lập phiếu. */
  userId: string;
  idempotencyKey: string;
}

export interface ReverseInput {
  documentId: string;
  note?: string;
  userId: string;
  idempotencyKey: string;
}

/** Số lượng có dấu: dương là vào kho, âm là ra khỏi kho. */
export interface StockChange {
  lotId: string;
  delta: number;
}

export interface NewDocument {
  type: DocumentType;
  warehouseId: string;
  note: string | null;
  reversesId: string | null;
  userId: string;
  idempotencyKey: string;
  changes: StockChange[];
}
