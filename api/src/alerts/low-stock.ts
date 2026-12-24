import { EntityManager } from 'typeorm';

export const ALERTS_CONSUMER = 'alerts';

const TOTALS = `
  SELECT p.id, p.min_stock, p.is_active, coalesce(sum(b.quantity), 0) AS total
  FROM products p
  LEFT JOIN lots l ON l.product_id = p.id
  LEFT JOIN stock_balances b ON b.lot_id = l.id
  WHERE p.id = ANY($1::uuid[])
  GROUP BY p.id`;

/**
 * Mở hoặc đóng cảnh báo theo tồn hiện tại của sản phẩm ở mọi kho (FR-12).
 * Dựa vào số tồn lúc này chứ không phải trong sự kiện, nên sự kiện tới sai thứ tự vẫn đúng.
 */
export async function refreshLowStockAlerts(
  manager: EntityManager,
  productIds: string[],
): Promise<void> {
  await manager.query(
    `INSERT INTO alerts (product_id)
     SELECT id FROM (${TOTALS}) t WHERE is_active AND total < min_stock
     ON CONFLICT (product_id) WHERE resolved_at IS NULL DO NOTHING`,
    [productIds],
  );
  await manager.query(
    `UPDATE alerts a SET resolved_at = now()
     FROM (${TOTALS}) t
     WHERE a.product_id = t.id AND a.resolved_at IS NULL AND (t.total >= t.min_stock OR NOT t.is_active)`,
    [productIds],
  );
}
