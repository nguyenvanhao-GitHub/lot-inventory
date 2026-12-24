import { DataSource } from 'typeorm';
import { addDays, businessDay } from '../common/clock';
import { requireEnv } from '../config/env';
import { databaseOptions } from '../database/database.options';
import { rebuildDailyFlows } from '../reports/daily-flows';
import { ReportsService } from '../reports/reports.service';
import { StockQueryService } from '../stock/stock-query.service';
import { runCommand } from './run-command';

/**
 * Đo thời gian truy vấn trên 1 triệu dòng sổ, trước và sau khi tối ưu.
 * Dùng database riêng có đuôi _bench, tự tạo nếu chưa có. Lần đầu mất vài phút để nạp dữ liệu.
 */
const RUNS = 15;

runCommand(async (main) => {
  const url = new URL(requireEnv('DATABASE_URL'));
  url.pathname += '_bench';
  const name = url.pathname.slice(1);
  const existing = await main.query<unknown[]>(`SELECT 1 FROM pg_database WHERE datname = $1`, [
    name,
  ]);
  if (!existing.length) await main.query(`CREATE DATABASE "${name}"`);

  const db = new DataSource(databaseOptions(url.toString()));
  await db.initialize();
  try {
    await db.runMigrations();
    const [{ filled }] = await db.query<[{ filled: boolean }]>(
      `SELECT EXISTS (SELECT 1 FROM stock_movements) AS filled`,
    );
    if (!filled) await fill(db);
    await measure(db);
  } finally {
    await db.destroy();
  }
});

/**
 * 250.000 phiếu, mỗi phiếu 4 lô, trải đều trên 365 ngày, 2 kho và 250 sản phẩm.
 * Tức mỗi sản phẩm ở mỗi kho có khoảng 5 dòng sổ một ngày. Con số này quyết định daily_flows
 * nhỏ hơn sổ bao nhiêu lần, nên khi nói về kết quả đo phải nói kèm nó.
 */
async function fill(db: DataSource): Promise<void> {
  console.log('Đang nạp 1 triệu dòng...');
  await db.transaction(async (manager) => {
    await manager.query(`
      INSERT INTO users (email, password_hash, full_name, role)
      VALUES ('bench@example.com', '-', 'Bench', 'KEEPER');
      INSERT INTO warehouses (code, name) SELECT 'K' || i, 'Kho ' || i FROM generate_series(1, 2) i;
      INSERT INTO products (sku, name, unit)
      SELECT 'SP-' || i, 'Sản phẩm ' || i, 'cái' FROM generate_series(1, 250) i;
      INSERT INTO lots (product_id, lot_code, expires_on)
      SELECT p.id, p.sku || '-' || i, current_date + 30 * i FROM products p, generate_series(1, 4) i;

      CREATE TEMP TABLE doc ON COMMIT DROP AS
      SELECT n, gen_random_uuid() AS id, now() - (250000 - n) * interval '126 seconds' AS created_at,
             n % 2 AS warehouse, (n / 2) % 250 AS slot, n / 500 AS round
      FROM generate_series(0, 249999) n;
      CREATE TEMP TABLE w ON COMMIT DROP AS
      SELECT id, row_number() OVER (ORDER BY code) - 1 AS n FROM warehouses;
      CREATE TEMP TABLE l ON COMMIT DROP AS
      SELECT id, row_number() OVER (ORDER BY id) - 1 AS n FROM lots;

      -- Mỗi lô ở mỗi kho lần lượt nhập 20 rồi xuất 15, nên tồn không bao giờ âm.
      INSERT INTO stock_documents
        (id, type, warehouse_id, idempotency_key, request_hash, created_by, created_at)
      SELECT doc.id, CASE WHEN round % 2 = 0 THEN 'RECEIPT' ELSE 'ISSUE' END, w.id,
             'bench-' || doc.n, repeat('0', 64), (SELECT id FROM users), doc.created_at
      FROM doc JOIN w ON w.n = doc.warehouse ORDER BY doc.n;

      INSERT INTO stock_movements
        (document_id, warehouse_id, lot_id, quantity, balance_after, created_at)
      SELECT doc.id, w.id, l.id, CASE WHEN round % 2 = 0 THEN 20 ELSE -15 END,
             (round / 2) * 5 + CASE WHEN round % 2 = 0 THEN 20 ELSE 5 END, doc.created_at
      FROM doc
      JOIN w ON w.n = doc.warehouse
      JOIN l ON l.n / 4 = doc.slot
      ORDER BY doc.n;

      INSERT INTO stock_balances (warehouse_id, lot_id, quantity)
      SELECT warehouse_id, lot_id, sum(quantity) FROM stock_movements GROUP BY 1, 2;

      -- Sự kiện của 30 ngày gần nhất, như khi hệ thống chạy thật.
      INSERT INTO outbox_events (type, payload, created_at, published_at)
      SELECT 'stock.posted', jsonb_build_object('documentId', id), created_at, created_at
      FROM stock_documents WHERE created_at > now() - interval '30 days';
    `);
  });
  await rebuildDailyFlows(db);
  await db.query('VACUUM ANALYZE');
}

async function measure(db: DataSource): Promise<void> {
  const reports = new ReportsService(db);
  const queries = new StockQueryService(db);
  const mismatches = await reports.reconcile();
  if (mismatches.length) throw new Error('Dữ liệu đo bị sai: sổ không khớp tồn');

  const to = businessDay();
  const from = addDays(to, -29);
  const [{ id: lotId }] = await db.query<[{ id: string }]>(`SELECT id FROM lots LIMIT 1`);

  const rows = [
    {
      'Truy vấn': 'Báo cáo nhập xuất tồn 30 ngày',
      'Trước (ms)': await median(() => flowFromLedger(db, from, to)),
      'Sau (ms)': await median(() => reports.stockFlow(from, to)),
      'Cách tối ưu': 'bảng daily_flows cộng sẵn',
    },
    {
      'Truy vấn': 'Lịch sử một lô',
      'Trước (ms)': await withoutIndex(db, 'idx_movements_lot', (q) => q.lotHistory(lotId)),
      'Sau (ms)': await median(() => queries.lotHistory(lotId)),
      'Cách tối ưu': 'index (lot_id, id)',
    },
    {
      'Truy vấn': 'Trang đầu danh sách phiếu',
      'Trước (ms)': await withoutIndex(db, 'idx_documents_created', (q) =>
        q.listDocuments({ page: 1 }),
      ),
      'Sau (ms)': await median(() => queries.listDocuments({ page: 1 })),
      'Cách tối ưu': 'index (created_at DESC, id)',
    },
  ];
  const [size] = await db.query<[{ movements: number; days: number; version: string }]>(
    `SELECT (SELECT count(*)::int FROM stock_movements) AS movements,
            (SELECT count(*)::int FROM daily_flows) AS days,
            current_setting('server_version') AS version`,
  );
  console.log(`PostgreSQL ${size.version}, trung vị của ${RUNS} lần đo`);
  console.log(`${size.movements} dòng sổ, ${size.days} dòng daily_flows`);
  console.table(rows);
}

/** Cách viết ban đầu: cộng trực tiếp từ sổ mỗi lần mở báo cáo. */
function flowFromLedger(db: DataSource, from: string, to: string): Promise<unknown> {
  return db.query(
    `SELECT l.product_id,
            coalesce(sum(m.quantity) FILTER (WHERE m.created_at < $1::timestamptz), 0) AS opening,
            coalesce(sum(m.quantity) FILTER (WHERE m.created_at >= $1::timestamptz AND m.quantity > 0), 0) AS received,
            coalesce(-sum(m.quantity) FILTER (WHERE m.created_at >= $1::timestamptz AND m.quantity < 0), 0) AS issued
     FROM stock_movements m
     JOIN lots l ON l.id = m.lot_id
     WHERE m.created_at < $2::timestamptz
     GROUP BY l.product_id`,
    [`${from}T00:00:00+07:00`, `${addDays(to, 1)}T00:00:00+07:00`],
  );
}

/** Bỏ index trong một transaction rồi rollback, nên database không thay đổi sau khi đo. */
async function withoutIndex(
  db: DataSource,
  index: string,
  run: (queries: StockQueryService) => Promise<unknown>,
): Promise<number> {
  const runner = db.createQueryRunner();
  await runner.startTransaction();
  try {
    await runner.query(`DROP INDEX ${index}`);
    // Chạy qua đúng kết nối đang bỏ index.
    const source = { query: (sql: string, params: unknown[]) => runner.query(sql, params) };
    return await median(() => run(new StockQueryService(source as unknown as DataSource)));
  } finally {
    await runner.rollbackTransaction();
    await runner.release();
  }
}

async function median(run: () => Promise<unknown>): Promise<number> {
  await run(); // Lần đầu để nạp cache, không tính.
  const times: number[] = [];
  for (let i = 0; i < RUNS; i++) {
    const start = performance.now();
    await run();
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  return Number(times[Math.floor(RUNS / 2)].toFixed(1));
}
