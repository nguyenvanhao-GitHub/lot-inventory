import { EntityManager } from 'typeorm';

export interface EventPayloads {
  /** Một phiếu vừa được ghi sổ. */
  'stock.posted': {
    documentId: string;
    /** Ngày nghiệp vụ theo giờ Việt Nam. */
    day: string;
    warehouseId: string;
    productIds: string[];
    movements: { productId: string; quantity: number }[];
  };
  'product.updated': { productIds: string[] };
}

export type EventType = keyof EventPayloads;

/**
 * Ghi sự kiện vào database, chưa gửi đi. Bắt buộc truyền manager của transaction đang chạy:
 * phiếu và sự kiện cùng được lưu, hoặc cùng không.
 */
export async function emitEvent<T extends EventType>(
  manager: EntityManager,
  type: T,
  payload: EventPayloads[T],
): Promise<void> {
  await manager.query(`INSERT INTO outbox_events (type, payload) VALUES ($1, $2)`, [
    type,
    JSON.stringify(payload),
  ]);
}
