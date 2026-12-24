import { ConfirmChannel } from 'amqplib';
import { DataSource } from 'typeorm';

const BATCH_SIZE = 100;

interface OutboxRow {
  id: string;
  eventId: string;
  type: string;
  payload: unknown;
}

/**
 * Gửi các sự kiện chưa gửi sang RabbitMQ, trả về số sự kiện đã gửi.
 *
 * Chỉ đánh dấu đã gửi sau khi RabbitMQ xác nhận. Nếu tiến trình chết ở giữa, sự kiện được gửi
 * lại lần nữa: có thể trùng, nhưng không mất. Nơi nhận tự bỏ tin trùng.
 */
export function publishPending(
  dataSource: DataSource,
  channel: ConfirmChannel,
  exchange: string,
): Promise<number> {
  return dataSource.transaction(async (manager) => {
    // SKIP LOCKED: hai worker chạy cùng lúc sẽ lấy hai phần khác nhau thay vì chờ nhau.
    const events = await manager.query<OutboxRow[]>(
      `SELECT id, event_id AS "eventId", type, payload FROM outbox_events
       WHERE published_at IS NULL ORDER BY id LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED`,
    );
    if (!events.length) return 0;

    for (const { eventId, type, payload } of events) {
      channel.publish(exchange, type, Buffer.from(JSON.stringify(payload)), {
        messageId: eventId,
        type,
        contentType: 'application/json',
        persistent: true,
      });
    }
    await channel.waitForConfirms();
    await manager.query(
      `UPDATE outbox_events SET published_at = now() WHERE id = ANY($1::bigint[])`,
      [events.map((event) => event.id)],
    );
    return events.length;
  });
}
