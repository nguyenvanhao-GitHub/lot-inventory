export type Role = 'KEEPER' | 'MANAGER';
export type DocumentType = 'RECEIPT' | 'ISSUE' | 'DISPOSAL' | 'REVERSAL';

export interface CurrentUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  unit: string;
  minStock: number;
  isActive: boolean;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface Lot {
  id: string;
  lotCode: string;
  /** YYYY-MM-DD, null nếu hàng không có hạn. */
  expiresOn: string | null;
  product: Product;
}

export interface StockRow {
  warehouseId: string;
  warehouseCode: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  minStock: number;
  lotId: string;
  lotCode: string;
  expiresOn: string | null;
  quantity: number;
}

export interface StockList {
  /** Ngày hôm nay theo giờ Việt Nam, do server trả về. */
  today: string;
  rows: StockRow[];
}

export interface Suggestion {
  lines: { lotId: string; lotCode: string; expiresOn: string | null; quantity: number }[];
  shortage: number;
}

export interface DocumentSummary {
  id: string;
  code: string;
  type: DocumentType;
  warehouseCode: string;
  note: string | null;
  createdBy: string;
  createdAt: string;
  lineCount: number;
  reversesCode: string | null;
  reversedByCode: string | null;
}

export interface DocumentDetail extends DocumentSummary {
  lines: {
    lotId: string;
    lotCode: string;
    expiresOn: string | null;
    sku: string;
    productName: string;
    unit: string;
    quantity: number;
    balanceAfter: number;
  }[];
}

export interface LotMovement {
  id: string;
  quantity: number;
  balanceAfter: number;
  createdAt: string;
  documentId: string;
  documentCode: string;
  type: DocumentType;
  warehouseCode: string;
  createdBy: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface StockFlow {
  rows: {
    productId: string;
    sku: string;
    productName: string;
    unit: string;
    opening: number;
    received: number;
    issued: number;
    closing: number;
  }[];
  pendingDocuments: number;
}

export interface Mismatch {
  warehouseCode: string;
  lotId: string;
  lotCode: string;
  productName: string;
  balance: number;
  ledger: number;
}

export interface Alert {
  id: string;
  createdAt: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  minStock: number;
  total: number;
}
