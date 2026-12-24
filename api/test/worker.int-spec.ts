import { ChannelModel, connect } from 'amqplib';
import { randomUUID } from 'crypto';
import { setTimeout as sleep } from 'timers/promises';
import { DataSource } from 'typeorm';
import { businessDay } from '../src/common/clock';
import { handleOnce } from '../src/messaging/event-handler';
import { QUEUES, Topology } from '../src/messaging/topology';
import { Worker } from '../src/messaging/worker';
import { rebuildDailyFlows } from '../src/reports/daily-flows';
import { ReportsService } from '../src/reports/reports.service';
import { StockService } from '../src/stock/stock.service';
import {
  Basics,
  clearData,
  countRows,
  openTestDatabase,
  postBy,
  seedBasics,
  seedLot,
} from './support/test-database';

const rabbitUrl = process.env.TEST_RABBITMQ_URL ?? 'amqp://app:app@127.0.0.1:5673';

async function waitUntil(condition: () => Promise<boolean>, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error('Chờ quá lâu');
    await sleep(50);
  }
}

describe('Worker và RabbitMQ', () => {
  const topology = new Topology('test.');
  let db: DataSource;
  let rabbit: ChannelModel;
  let worker: Worker;
  let stock: StockService;
  let basics: Basics;

  const allHandled = async () => {
    const events = await countRows(db, 'outbox_events', `type = 'stock.posted'`);
    return (await countRows(db, 'processed_events')) === events * QUEUES.length;
  };
  const report = () => new ReportsService(db).stockFlow(businessDay(), businessDay());
  const openAlerts = () => countRows(db, 'alerts', 'resolved_at IS NULL');

  beforeAll(async () => {
    db = await openTestDatabase();
    rabbit = await connect(rabbitUrl);
    stock = new StockService(db);
  });
  afterAll(async () => {
    await rabbit.close();
    await db.destroy();
  });
  beforeEach(async () => {
    const channel = await rabbit.createChannel();
    await topology.declare(channel);
    for (const { consumer } of QUEUES) {
      await channel.purgeQueue(topology.queue(consumer));
      await channel.purgeQueue(topology.deadQueue(consumer));
    }
    await channel.close();
    await clearData(db);
    basics = await seedBasics(db, 50);
    worker = new Worker(db, { rabbitUrl, topology, pollMs: 20, retryMs: 20 });
  });
  afterEach(() => worker.stop());

  it('worker tắt, lập 100 phiếu, bật lại: xử lý đủ 100 sự kiện, không trùng', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 1000 });
    for (let i = 0; i < 100; i++) {
      await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 2 }] });
    }
    expect((await report()).pendingDocuments).toBe(101);

    worker.start();
    await waitUntil(allHandled);

    const { rows, pendingDocuments } = await report();
    expect(pendingDocuments).toBe(0);
    expect(rows).toEqual([
      expect.objectContaining({ opening: 0, received: 1000, issued: 200, closing: 800 }),
    ]);
  });

  it('nhận trùng một tin chỉ cộng một lần', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 10 });
    await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 4 }] });
    const events = await db.query<{ event_id: string; payload: unknown }[]>(
      `SELECT event_id, payload FROM outbox_events`,
    );
    const results = await Promise.all(
      [...events, ...events, ...events].map((e) =>
        handleOnce(db, 'reports', e.event_id, e.payload),
      ),
    );
    expect(results.filter(Boolean)).toHaveLength(2);
    expect((await report()).rows[0]).toMatchObject({ received: 10, issued: 4, closing: 6 });
  });

  it('FR-12: cảnh báo mở một lần khi thiếu hàng và tự đóng khi nhập đủ', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 60 });
    worker.start();
    await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 20 }] });
    await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 5 }] });
    await waitUntil(allHandled);
    expect(await countRows(db, 'alerts')).toBe(1);
    expect(await openAlerts()).toBe(1);

    await stock.receive({ ...postBy(basics), lines: [{ lotId, quantity: 100 }] });
    await waitUntil(allHandled);
    expect(await openAlerts()).toBe(0);
  });

  it('tin không xử lý được chuyển sang dead-letter queue, tin sau vẫn chạy', async () => {
    const channel = await rabbit.createConfirmChannel();
    channel.publish(topology.exchange, 'stock.posted', Buffer.from('không phải JSON'), {
      messageId: randomUUID(),
    });
    await channel.waitForConfirms();
    await seedLot(db, basics, { code: 'A', quantity: 10 });
    worker.start();

    await waitUntil(allHandled);
    await waitUntil(async () => {
      const dead = await channel.checkQueue(topology.deadQueue('reports'));
      return dead.messageCount === 1;
    });
    await channel.close();
  });

  it('kết nối RabbitMQ bị đứt thì tự nối lại và xử lý tiếp', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 100 });
    worker.start();
    await waitUntil(allHandled);
    // Đóng kết nối ngay trong worker, giống như khi RabbitMQ khởi động lại.
    const live = (worker as unknown as { connection: ChannelModel }).connection;
    await live.close();

    await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 1 }] });
    await waitUntil(allHandled);
    expect((await report()).rows[0]).toMatchObject({ closing: 99 });
  });

  it('tính lại số liệu ngày từ sổ cho cùng kết quả, tin còn trong queue không cộng thêm', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 30 });
    await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 12 }] });
    await rebuildDailyFlows(db);
    worker.start();
    await waitUntil(allHandled);
    expect((await report()).rows[0]).toMatchObject({ received: 30, issued: 12, closing: 18 });
  });
});
