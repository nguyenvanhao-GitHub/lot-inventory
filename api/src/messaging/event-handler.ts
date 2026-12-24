import { DataSource, EntityManager } from 'typeorm';
import { ALERTS_CONSUMER, refreshLowStockAlerts } from '../alerts/low-stock';
import { addToDailyFlows, REPORTS_CONSUMER } from '../reports/daily-flows';
import { EventPayloads } from './outbox';

type Handler = (manager: EntityManager, payload: unknown) => Promise<void>;

const HANDLERS: Record<string, Handler> = {
  [ALERTS_CONSUMER]: (manager, payload) =>
    refreshLowStockAlerts(manager, (payload as EventPayloads['product.updated']).productIds),
  [REPORTS_CONSUMER]: (manager, payload) =>
    addToDailyFlows(manager, payload as EventPayloads['stock.posted']),
};

/**
 * Xử lý một sự kiện đúng một lần cho mỗi nơi nhận. Trả về false nếu đã xử lý từ trước.
 * Dấu "đã xử lý" và kết quả nằm trong cùng transaction, nên không thể có cái này mà thiếu cái kia.
 */
export function handleOnce(
  dataSource: DataSource,
  consumer: string,
  eventId: string,
  payload: unknown,
): Promise<boolean> {
  return dataSource.transaction(async (manager) => {
    const inserted = await manager.query<unknown[]>(
      `INSERT INTO processed_events (consumer, event_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING RETURNING event_id`,
      [consumer, eventId],
    );
    if (!inserted.length) return false;
    await HANDLERS[consumer](manager, payload);
    return true;
  });
}
