import { MigrationInterface, QueryRunner } from 'typeorm';

/** Bản 2: sự kiện gửi sang RabbitMQ, cảnh báo và số liệu nhập xuất theo ngày. */
export class EventsAndReports1798100000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      -- Sự kiện được ghi cùng transaction với phiếu, nên không thể có phiếu mà mất sự kiện.
      CREATE TABLE outbox_events (
        id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        event_id     uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid(),
        type         varchar(64) NOT NULL,
        payload      jsonb       NOT NULL,
        created_at   timestamptz NOT NULL DEFAULT now(),
        published_at timestamptz
      );
      CREATE INDEX idx_outbox_unpublished ON outbox_events (id) WHERE published_at IS NULL;

      -- RabbitMQ có thể giao một tin nhiều lần. Dòng ở đây nghĩa là "nơi nhận này đã làm rồi".
      CREATE TABLE processed_events (
        consumer     varchar(64) NOT NULL,
        event_id     uuid        NOT NULL,
        processed_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (consumer, event_id)
      );

      CREATE TABLE alerts (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id  uuid        NOT NULL REFERENCES products (id),
        created_at  timestamptz NOT NULL DEFAULT now(),
        resolved_at timestamptz
      );
      -- Mỗi sản phẩm chỉ có tối đa một cảnh báo đang mở (FR-12).
      CREATE UNIQUE INDEX uq_alerts_open ON alerts (product_id) WHERE resolved_at IS NULL;

      -- Số liệu cộng sẵn cho báo cáo (FR-10). Dựng lại được từ stock_movements.
      CREATE TABLE daily_flows (
        day          date    NOT NULL,
        warehouse_id uuid    NOT NULL REFERENCES warehouses (id),
        product_id   uuid    NOT NULL REFERENCES products (id),
        qty_in       integer NOT NULL DEFAULT 0,
        qty_out      integer NOT NULL DEFAULT 0,
        PRIMARY KEY (day, warehouse_id, product_id)
      );

      CREATE INDEX idx_documents_created ON stock_documents (created_at DESC, id);
      CREATE INDEX idx_balances_lot ON stock_balances (lot_id);
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP INDEX idx_documents_created, idx_balances_lot;
      DROP TABLE daily_flows, alerts, processed_events, outbox_events;
    `);
  }
}
