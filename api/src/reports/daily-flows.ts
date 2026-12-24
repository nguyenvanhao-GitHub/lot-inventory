import { DataSource, EntityManager } from 'typeorm';
import { BUSINESS_TIME_ZONE } from '../common/clock';
import { EventPayloads } from '../messaging/outbox';

export const REPORTS_CONSUMER = 'reports';

/** Cộng một phiếu vào số liệu ngày. Chỉ được gọi một lần cho mỗi sự kiện. */
export async function addToDailyFlows(
  manager: EntityManager,
  { day, warehouseId, movements }: EventPayloads['stock.posted'],
): Promise<void> {
  await manager.query(
    `INSERT INTO daily_flows AS f (day, warehouse_id, product_id, qty_in, qty_out)
     SELECT $1, $2, product_id, sum(greatest(quantity, 0)), sum(greatest(-quantity, 0))
     FROM unnest($3::uuid[], $4::int[]) AS m (product_id, quantity)
     GROUP BY product_id
     ORDER BY product_id
     ON CONFLICT (day, warehouse_id, product_id) DO UPDATE
       SET qty_in = f.qty_in + excluded.qty_in, qty_out = f.qty_out + excluded.qty_out`,
    [day, warehouseId, movements.map((m) => m.productId), movements.map((m) => m.quantity)],
  );
}

/**
 * Tính lại toàn bộ số liệu ngày từ sổ. Dùng khi nạp dữ liệu lớn hoặc nghi số liệu sai.
 * Khóa sổ trong lúc tính, nên phiếu mới phải chờ tới khi tính xong.
 */
export async function rebuildDailyFlows(dataSource: DataSource): Promise<void> {
  await dataSource.transaction(async (manager) => {
    await manager.query(`LOCK TABLE stock_movements IN SHARE MODE`);
    await manager.query(`LOCK TABLE processed_events IN EXCLUSIVE MODE`);
    await manager.query(`TRUNCATE daily_flows`);
    await manager.query(
      `INSERT INTO daily_flows (day, warehouse_id, product_id, qty_in, qty_out)
       SELECT (m.created_at AT TIME ZONE $1)::date, m.warehouse_id, l.product_id,
              coalesce(sum(m.quantity) FILTER (WHERE m.quantity > 0), 0),
              coalesce(-sum(m.quantity) FILTER (WHERE m.quantity < 0), 0)
       FROM stock_movements m
       JOIN lots l ON l.id = m.lot_id
       GROUP BY 1, 2, 3`,
      [BUSINESS_TIME_ZONE],
    );
    // Mọi phiếu hiện có đã được tính, nên tin còn nằm trong queue phải được bỏ qua.
    await manager.query(
      `INSERT INTO processed_events (consumer, event_id)
       SELECT $1, event_id FROM outbox_events WHERE type = 'stock.posted'
       ON CONFLICT DO NOTHING`,
      [REPORTS_CONSUMER],
    );
  });
}
