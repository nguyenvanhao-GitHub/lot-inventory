import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { requireEnv } from '../../src/config/env';
import { databaseOptions } from '../../src/database/database.options';
import { StockService } from '../../src/stock/stock.service';

/** Mở database test và chạy migration. Từ chối database không có đuôi _test vì test xóa dữ liệu. */
export async function openTestDatabase(): Promise<DataSource> {
  const db = new DataSource(databaseOptions(testDatabaseUrl()));
  await db.initialize();
  await db.runMigrations();
  return db;
}

export function testDatabaseUrl(): string {
  const url = requireEnv('DATABASE_URL');
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL phải trỏ tới database có tên kết thúc bằng _test');
  }
  return url;
}

export async function clearData(db: DataSource): Promise<void> {
  await db.query(
    `TRUNCATE outbox_events, processed_events, alerts, daily_flows, stock_movements, stock_balances,
              stock_documents, lots, products, warehouses, users`,
  );
}

type IdRow = [{ id: string }];

/** Dữ liệu tối thiểu: một thủ kho, một kho, một sản phẩm. */
export async function seedBasics(db: DataSource, minStock = 0) {
  const [user] = await db.query<IdRow>(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ('keeper@example.com', 'khong-dung-de-dang-nhap', 'Thủ kho', 'KEEPER') RETURNING id`,
  );
  const [warehouse] = await db.query<IdRow>(
    `INSERT INTO warehouses (code, name) VALUES ('HN', 'Kho Hà Nội') RETURNING id`,
  );
  const [product] = await db.query<IdRow>(
    `INSERT INTO products (sku, name, unit, min_stock) VALUES ('SUA-01', 'Sữa hộp', 'hộp', $1)
     RETURNING id`,
    [minStock],
  );
  return { userId: user.id, warehouseId: warehouse.id, productId: product.id };
}

export type Basics = Awaited<ReturnType<typeof seedBasics>>;

/** Phần chung của mọi phiếu, kèm một khóa chống trùng mới. */
export const postBy = ({ warehouseId, userId }: Basics) => ({
  warehouseId,
  userId,
  idempotencyKey: randomUUID(),
});

/** Tạo một lô và nhập sẵn hàng. */
export async function seedLot(
  db: DataSource,
  basics: Basics,
  options: { code: string; quantity: number; expiresOn?: string },
): Promise<string> {
  const [lot] = await db.query<IdRow>(
    `INSERT INTO lots (product_id, lot_code, expires_on) VALUES ($1, $2, $3) RETURNING id`,
    [basics.productId, options.code, options.expiresOn ?? null],
  );
  if (options.quantity > 0) {
    const lines = [{ lotId: lot.id, quantity: options.quantity }];
    await new StockService(db).receive({ ...postBy(basics), lines });
  }
  return lot.id;
}

export async function balanceOf(db: DataSource, warehouseId: string, lotId: string) {
  const rows = await db.query<{ quantity: number }[]>(
    `SELECT quantity FROM stock_balances WHERE warehouse_id = $1 AND lot_id = $2`,
    [warehouseId, lotId],
  );
  return rows[0]?.quantity ?? 0;
}

export async function countRows(db: DataSource, table: string, where = 'true'): Promise<number> {
  const [row] = await db.query<[{ n: number }]>(
    `SELECT count(*)::int AS n FROM ${table} WHERE ${where}`,
  );
  return row.n;
}
