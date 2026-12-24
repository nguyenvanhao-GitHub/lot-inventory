import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bảy bảng của bản 1. Viết SQL tay để thấy rõ từng ràng buộc.
 * Mã BR-xx là quy tắc trong docs/DAC-TA.md.
 */
export class Init1798000000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE users (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email         varchar(255) NOT NULL UNIQUE CHECK (email = lower(email)),
        password_hash varchar(255) NOT NULL,
        full_name     varchar(100) NOT NULL,
        role          varchar(16)  NOT NULL CHECK (role IN ('KEEPER', 'MANAGER')),
        is_active     boolean      NOT NULL DEFAULT true,
        created_at    timestamptz  NOT NULL DEFAULT now()
      );

      CREATE TABLE warehouses (
        id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code      varchar(32)  NOT NULL UNIQUE,
        name      varchar(120) NOT NULL,
        is_active boolean      NOT NULL DEFAULT true
      );

      CREATE TABLE products (
        id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        sku       varchar(64)  NOT NULL UNIQUE,
        name      varchar(200) NOT NULL,
        unit      varchar(32)  NOT NULL,
        min_stock integer      NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
        is_active boolean      NOT NULL DEFAULT true
      );

      CREATE TABLE lots (
        id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id uuid        NOT NULL REFERENCES products (id),
        lot_code   varchar(64) NOT NULL,
        expires_on date,
        UNIQUE (product_id, lot_code)
      );

      CREATE SEQUENCE stock_document_code_seq;

      CREATE TABLE stock_documents (
        id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code            varchar(20) NOT NULL UNIQUE
                        DEFAULT 'PK' || lpad(nextval('stock_document_code_seq')::text, 6, '0'),
        type            varchar(16) NOT NULL
                        CHECK (type IN ('RECEIPT', 'ISSUE', 'DISPOSAL', 'REVERSAL')),
        warehouse_id    uuid        NOT NULL REFERENCES warehouses (id),
        note            text,
        idempotency_key varchar(64) NOT NULL,
        request_hash    char(64)    NOT NULL,
        reverses_id     uuid        UNIQUE REFERENCES stock_documents (id), -- BR-07
        created_by      uuid        NOT NULL REFERENCES users (id),
        created_at      timestamptz NOT NULL DEFAULT now(),
        UNIQUE (created_by, idempotency_key),                               -- BR-08
        CHECK ((type = 'REVERSAL') = (reverses_id IS NOT NULL)),
        CHECK (type <> 'DISPOSAL' OR length(trim(coalesce(note, ''))) > 0)  -- BR-06
      );

      CREATE TABLE stock_balances (
        warehouse_id uuid    NOT NULL REFERENCES warehouses (id),
        lot_id       uuid    NOT NULL REFERENCES lots (id),
        quantity     integer NOT NULL CHECK (quantity >= 0),                -- BR-01
        PRIMARY KEY (warehouse_id, lot_id)
      );

      CREATE TABLE stock_movements (
        id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        document_id   uuid        NOT NULL REFERENCES stock_documents (id),
        warehouse_id  uuid        NOT NULL REFERENCES warehouses (id),
        lot_id        uuid        NOT NULL REFERENCES lots (id),
        quantity      integer     NOT NULL CHECK (quantity <> 0),
        balance_after integer     NOT NULL CHECK (balance_after >= 0),
        created_at    timestamptz NOT NULL DEFAULT now(),
        UNIQUE (document_id, lot_id)
      );
      CREATE INDEX idx_movements_lot ON stock_movements (lot_id, id);
    `);

    // BR-02: sổ chỉ được thêm dòng.
    await q.query(`
      CREATE FUNCTION reject_movement_change() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'stock_movements chỉ được thêm dòng, không được %', TG_OP;
      END $$;

      CREATE TRIGGER stock_movements_append_only
        BEFORE UPDATE OR DELETE ON stock_movements
        FOR EACH ROW EXECUTE FUNCTION reject_movement_change();
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`
      DROP TABLE stock_movements, stock_balances, stock_documents, lots, products, warehouses, users;
      DROP SEQUENCE stock_document_code_seq;
      DROP FUNCTION reject_movement_change();
    `);
  }
}
