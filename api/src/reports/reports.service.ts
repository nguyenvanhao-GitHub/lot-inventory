import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DomainError } from '../common/domain-error';
import { REPORTS_CONSUMER } from './daily-flows';

export interface StockFlowRow {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  opening: number;
  received: number;
  issued: number;
  closing: number;
}

@Injectable()
export class ReportsService {
  constructor(private readonly dataSource: DataSource) {}

  /** Nhập, xuất, tồn từ ngày `from` đến hết ngày `to` (FR-10). Phiếu đảo tính theo chiều hàng. */
  async stockFlow(from: string, to: string, warehouseId?: string) {
    if (from > to)
      throw new DomainError('VALIDATION_FAILED', 'Ngày bắt đầu phải trước ngày kết thúc');
    const [rows, [{ pending }]] = await Promise.all([
      this.dataSource.query<StockFlowRow[]>(
        `WITH flow AS (
           SELECT product_id,
                  coalesce(sum(qty_in - qty_out) FILTER (WHERE day < $1), 0)::int AS opening,
                  coalesce(sum(qty_in)  FILTER (WHERE day >= $1), 0)::int AS received,
                  coalesce(sum(qty_out) FILTER (WHERE day >= $1), 0)::int AS issued
           FROM daily_flows
           WHERE day <= $2 AND ($3::uuid IS NULL OR warehouse_id = $3)
           GROUP BY product_id
         )
         SELECT p.id AS "productId", p.sku, p.name AS "productName", p.unit,
                f.opening, f.received, f.issued, f.opening + f.received - f.issued AS closing
         FROM flow f
         JOIN products p ON p.id = f.product_id
         ORDER BY p.name, p.id`,
        [from, to, warehouseId ?? null],
      ),
      // Số liệu ngày được cập nhật sau phiếu một chút, nên báo rõ còn bao nhiêu phiếu chưa cộng.
      this.dataSource.query<[{ pending: number }]>(
        `SELECT count(*)::int AS pending
         FROM outbox_events o
         WHERE o.type = 'stock.posted'
           AND NOT EXISTS (SELECT 1 FROM processed_events p
                           WHERE p.consumer = $1 AND p.event_id = o.event_id)`,
        [REPORTS_CONSUMER],
      ),
    ]);
    return { from, to, rows, pendingDocuments: pending };
  }

  /** So tồn hiện tại với tổng sổ (BR-03). Danh sách rỗng nghĩa là khớp hoàn toàn. */
  reconcile() {
    return this.dataSource.query<unknown[]>(
      `WITH ledger AS (
         SELECT warehouse_id, lot_id, sum(quantity)::int AS total
         FROM stock_movements GROUP BY warehouse_id, lot_id
       )
       SELECT w.code AS "warehouseCode", l.lot_code AS "lotCode", l.id AS "lotId", p.name AS "productName",
              coalesce(b.quantity, 0) AS balance, coalesce(g.total, 0) AS ledger
       FROM stock_balances b
       FULL JOIN ledger g USING (warehouse_id, lot_id)
       JOIN warehouses w ON w.id = warehouse_id
       JOIN lots l ON l.id = lot_id
       JOIN products p ON p.id = l.product_id
       WHERE coalesce(b.quantity, 0) <> coalesce(g.total, 0)
       ORDER BY w.code, l.lot_code`,
    );
  }
}
