import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { addDays, businessDay } from '../common/clock';
import { DomainError } from '../common/domain-error';
import { likePattern } from '../common/validators';
import { allocate, Allocation, AvailableLot } from './allocation';
import { DocumentType } from './stock-document.entity';
import { DocumentsQuery, StockQuery, SuggestionQuery } from './stock.dto';

const PAGE_SIZE = 20;
const STOCK_LIMIT = 1000;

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

export interface DocumentSummary {
  id: string;
  code: string;
  type: DocumentType;
  warehouseCode: string;
  note: string | null;
  createdBy: string;
  createdAt: string;
  lineCount: number;
  /** Mã phiếu gốc, nếu đây là phiếu đảo. */
  reversesCode: string | null;
  /** Mã phiếu đảo, nếu phiếu này đã bị đảo. */
  reversedByCode: string | null;
}

const DOCUMENT_SUMMARY = `
  SELECT d.id, d.code, d.type, w.code AS "warehouseCode", d.note, u.full_name AS "createdBy",
         d.created_at AS "createdAt", original.code AS "reversesCode",
         reversal.code AS "reversedByCode",
         (SELECT count(*)::int FROM stock_movements m WHERE m.document_id = d.id) AS "lineCount"
  FROM stock_documents d
  JOIN warehouses w ON w.id = d.warehouse_id
  JOIN users u ON u.id = d.created_by
  LEFT JOIN stock_documents original ON original.id = d.reverses_id
  LEFT JOIN stock_documents reversal ON reversal.reverses_id = d.id`;

/** Chỉ đọc, không thay đổi tồn kho. */
@Injectable()
export class StockQueryService {
  constructor(private readonly dataSource: DataSource) {}

  async listStock(query: StockQuery): Promise<{ today: string; rows: StockRow[] }> {
    const today = businessDay();
    const expiresBefore =
      query.expiringWithin === undefined ? null : addDays(today, query.expiringWithin);
    const rows = await this.dataSource.query<StockRow[]>(
      `SELECT w.id AS "warehouseId", w.code AS "warehouseCode",
              p.id AS "productId", p.sku, p.name AS "productName", p.unit, p.min_stock AS "minStock",
              l.id AS "lotId", l.lot_code AS "lotCode", l.expires_on::text AS "expiresOn", b.quantity
       FROM stock_balances b
       JOIN lots l ON l.id = b.lot_id
       JOIN products p ON p.id = l.product_id
       JOIN warehouses w ON w.id = b.warehouse_id
       WHERE b.quantity > 0
         AND ($1::uuid IS NULL OR w.id = $1)
         AND ($2::uuid IS NULL OR p.id = $2)
         AND ($3::text IS NULL OR p.name ILIKE $3 OR p.sku ILIKE $3 OR l.lot_code ILIKE $3)
         AND ($4::date IS NULL OR l.expires_on <= $4)
       ORDER BY p.name, p.id, l.expires_on NULLS LAST, l.lot_code, w.code
       LIMIT ${STOCK_LIMIT}`,
      [
        query.warehouseId ?? null,
        query.productId ?? null,
        query.q ? likePattern(query.q) : null,
        expiresBefore,
      ],
    );
    return { today, rows };
  }

  async suggest({ warehouseId, productId, quantity }: SuggestionQuery): Promise<Allocation> {
    const lots = await this.dataSource.query<AvailableLot[]>(
      `SELECT l.id AS "lotId", l.lot_code AS "lotCode", l.expires_on::text AS "expiresOn",
              b.quantity AS available
       FROM stock_balances b
       JOIN lots l ON l.id = b.lot_id
       WHERE b.warehouse_id = $1 AND l.product_id = $2 AND b.quantity > 0
         AND (l.expires_on IS NULL OR l.expires_on >= $3)`,
      [warehouseId, productId, businessDay()],
    );
    return allocate(lots, quantity);
  }

  /** Lịch sử của một lô ở mọi kho, mới nhất trước. */
  lotHistory(lotId: string) {
    return this.dataSource.query<unknown[]>(
      `SELECT m.id, m.quantity, m.balance_after AS "balanceAfter", m.created_at AS "createdAt",
              d.id AS "documentId", d.code AS "documentCode", d.type, w.code AS "warehouseCode",
              u.full_name AS "createdBy"
       FROM stock_movements m
       JOIN stock_documents d ON d.id = m.document_id
       JOIN warehouses w ON w.id = m.warehouse_id
       JOIN users u ON u.id = d.created_by
       WHERE m.lot_id = $1
       ORDER BY m.id DESC
       LIMIT 200`,
      [lotId],
    );
  }

  async listDocuments({ type, warehouseId, page }: DocumentsQuery) {
    const filter = `WHERE ($1::text IS NULL OR d.type = $1) AND ($2::uuid IS NULL OR d.warehouse_id = $2)`;
    const params = [type ?? null, warehouseId ?? null];
    const [items, [{ total }]] = await Promise.all([
      this.dataSource.query<DocumentSummary[]>(
        `${DOCUMENT_SUMMARY} ${filter} ORDER BY d.created_at DESC, d.id LIMIT $3 OFFSET $4`,
        [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE],
      ),
      this.dataSource.query<[{ total: number }]>(
        `SELECT count(*)::int AS total FROM stock_documents d ${filter}`,
        params,
      ),
    ]);
    return { items, total, page, pageSize: PAGE_SIZE };
  }

  async getDocument(id: string) {
    const [summary] = await this.dataSource.query<DocumentSummary[]>(
      `${DOCUMENT_SUMMARY} WHERE d.id = $1`,
      [id],
    );
    if (!summary) throw new DomainError('NOT_FOUND', 'Không có phiếu này');
    const lines = await this.dataSource.query<unknown[]>(
      `SELECT l.id AS "lotId", l.lot_code AS "lotCode", l.expires_on::text AS "expiresOn",
              p.sku, p.name AS "productName", p.unit, m.quantity, m.balance_after AS "balanceAfter"
       FROM stock_movements m
       JOIN lots l ON l.id = m.lot_id
       JOIN products p ON p.id = l.product_id
       WHERE m.document_id = $1
       ORDER BY p.name, l.lot_code`,
      [id],
    );
    return { ...summary, lines };
  }
}
