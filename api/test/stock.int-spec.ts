import { setTimeout as sleep } from 'timers/promises';
import { DataSource, QueryRunner } from 'typeorm';
import { addDays, businessDay } from '../src/common/clock';
import { DomainError, ErrorCode } from '../src/common/domain-error';
import { ReportsService } from '../src/reports/reports.service';
import { StockService } from '../src/stock/stock.service';
import {
  balanceOf,
  Basics,
  clearData,
  countRows,
  openTestDatabase,
  postBy,
  seedBasics,
  seedLot,
} from './support/test-database';

const times = <T>(n: number, run: (i: number) => Promise<T>) =>
  Promise.allSettled(Array.from({ length: n }, (_, i) => run(i)));

/** Lỗi của những yêu cầu bị từ chối. */
const errorsOf = (results: PromiseSettledResult<unknown>[]): unknown[] =>
  results.flatMap((result) => (result.status === 'rejected' ? [result.reason as unknown] : []));

const failed = (code: ErrorCode) => ({ code }) as Partial<DomainError>;

const containing = (value: object): unknown => expect.objectContaining(value);

describe('Nhập, xuất và đảo phiếu', () => {
  let db: DataSource;
  let stock: StockService;
  let basics: Basics;

  const balance = (lotId: string) => balanceOf(db, basics.warehouseId, lotId);
  const mismatches = () => new ReportsService(db).reconcile();

  beforeAll(async () => {
    db = await openTestDatabase();
    stock = new StockService(db);
  });
  afterAll(() => db.destroy());
  beforeEach(async () => {
    await clearData(db);
    basics = await seedBasics(db);
  });

  it('T-01, T-02: 50 yêu cầu cùng xuất lô còn 10 thì đúng 10 yêu cầu thành công, sổ khớp tồn', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 10 });

    const results = await times(50, () =>
      stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 1 }] }),
    );

    const errors = errorsOf(results);
    expect(results.length - errors.length).toBe(10);
    // Phải bị từ chối vì thiếu hàng, không phải vì deadlock, timeout hay lỗi khác.
    expect(errors).toEqual(errors.map(() => containing(failed('INSUFFICIENT_STOCK'))));
    expect(await balance(lotId)).toBe(0);
    expect(await mismatches()).toEqual([]);
  });

  it('T-03: một dòng thiếu hàng thì cả phiếu không được ghi', async () => {
    const a = await seedLot(db, basics, { code: 'A', quantity: 5 });
    const b = await seedLot(db, basics, { code: 'B', quantity: 1 });

    const issue = stock.issue({
      ...postBy(basics),
      lines: [
        { lotId: a, quantity: 2 },
        { lotId: b, quantity: 2 },
      ],
    });

    await expect(issue).rejects.toMatchObject({
      ...failed('INSUFFICIENT_STOCK'),
      details: [{ lotId: b, lotCode: 'B', requested: 2, available: 1 }],
    });
    expect([await balance(a), await balance(b)]).toEqual([5, 1]);
    expect(await countRows(db, 'stock_documents', `type = 'ISSUE'`)).toBe(0);
    // Hai sự kiện của hai phiếu nhập ban đầu, không có sự kiện cho phiếu bị từ chối.
    expect(await countRows(db, 'outbox_events')).toBe(2);
  });

  it('T-04: 40 phiếu có thứ tự lô ngược nhau không gây deadlock', async () => {
    const a = await seedLot(db, basics, { code: 'A', quantity: 100 });
    const b = await seedLot(db, basics, { code: 'B', quantity: 100 });

    const results = await times(40, (i) => {
      const lines = [a, b].map((lotId) => ({ lotId, quantity: 1 }));
      return stock.issue({ ...postBy(basics), lines: i % 2 ? lines : lines.reverse() });
    });

    expect(errorsOf(results)).toEqual([]);
    expect([await balance(a), await balance(b)]).toEqual([60, 60]);
  });

  describe('T-05: khóa chống trùng', () => {
    it('gửi 5 lần cùng lúc chỉ tạo một phiếu', async () => {
      const lotId = await seedLot(db, basics, { code: 'A', quantity: 10 });
      const request = { ...postBy(basics), lines: [{ lotId, quantity: 1 }] };

      const documents = await Promise.all(Array.from({ length: 5 }, () => stock.issue(request)));

      expect(new Set(documents.map((d) => d.id)).size).toBe(1);
      expect(await balance(lotId)).toBe(9);
    });

    it('dùng lại khóa cho nội dung khác thì báo lỗi', async () => {
      const lotId = await seedLot(db, basics, { code: 'A', quantity: 10 });
      const request = postBy(basics);
      await stock.issue({ ...request, lines: [{ lotId, quantity: 1 }] });

      const other = stock.issue({ ...request, lines: [{ lotId, quantity: 2 }] });

      await expect(other).rejects.toMatchObject(failed('IDEMPOTENCY_KEY_REUSED'));
      expect(await balance(lotId)).toBe(9);
    });

    it('phiếu bị từ chối không chiếm khóa, sửa xong gửi lại được', async () => {
      const lotId = await seedLot(db, basics, { code: 'A', quantity: 1 });
      const request = postBy(basics);
      const tooMany = stock.issue({ ...request, lines: [{ lotId, quantity: 2 }] });
      await expect(tooMany).rejects.toMatchObject(failed('INSUFFICIENT_STOCK'));

      await stock.issue({ ...request, lines: [{ lotId, quantity: 1 }] });
      expect(await balance(lotId)).toBe(0);
    });
  });

  it('T-06: lô hết hạn hôm qua chỉ được xuất hủy, lô hết hạn hôm nay vẫn xuất được', async () => {
    const today = businessDay();
    const expired = await seedLot(db, basics, {
      code: 'CU',
      quantity: 5,
      expiresOn: addDays(today, -1),
    });
    const lastDay = await seedLot(db, basics, { code: 'MOI', quantity: 5, expiresOn: today });
    const lines = (lotId: string) => [{ lotId, quantity: 5 }];

    const issue = stock.issue({ ...postBy(basics), lines: lines(expired) });
    await expect(issue).rejects.toMatchObject(failed('LOT_EXPIRED'));
    await stock.issue({ ...postBy(basics), lines: lines(lastDay) });
    await stock.dispose({ ...postBy(basics), lines: lines(expired), note: 'Hết hạn' });

    expect([await balance(expired), await balance(lastDay)]).toEqual([0, 0]);
  });

  describe('T-07: phiếu đảo', () => {
    const reverse = (documentId: string) =>
      stock.reverse({ ...postBy(basics), documentId, note: 'Nhập nhầm' });

    it('đưa tồn về như trước phiếu gốc và chỉ đảo được một lần', async () => {
      const lotId = await seedLot(db, basics, { code: 'A', quantity: 10 });
      const issue = await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 4 }] });

      const results = await times(5, () => reverse(issue.id));

      const errors = errorsOf(results);
      expect(errors).toHaveLength(4);
      expect(errors).toEqual(errors.map(() => containing(failed('ALREADY_REVERSED'))));
      expect(await balance(lotId)).toBe(10);
      expect(await mismatches()).toEqual([]);
    });

    it('gửi lại cùng yêu cầu đảo thì nhận lại phiếu cũ', async () => {
      const lotId = await seedLot(db, basics, { code: 'A', quantity: 10 });
      const issue = await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 4 }] });
      const request = { ...postBy(basics), documentId: issue.id };

      const [first, second] = [await stock.reverse(request), await stock.reverse(request)];

      expect(second.id).toBe(first.id);
    });

    it('không đảo phiếu nhập khi hàng đã xuất bớt', async () => {
      const lotId = await seedLot(db, basics, { code: 'A', quantity: 0 });
      const receipt = await stock.receive({ ...postBy(basics), lines: [{ lotId, quantity: 10 }] });
      await stock.issue({ ...postBy(basics), lines: [{ lotId, quantity: 1 }] });

      await expect(reverse(receipt.id)).rejects.toMatchObject(failed('INSUFFICIENT_STOCK'));
      expect(await balance(lotId)).toBe(9);
    });

    it('không đảo một phiếu đảo', async () => {
      const lotId = await seedLot(db, basics, { code: 'A', quantity: 0 });
      const receipt = await stock.receive({ ...postBy(basics), lines: [{ lotId, quantity: 10 }] });
      const reversal = await reverse(receipt.id);
      await expect(reverse(reversal.id)).rejects.toMatchObject(failed('VALIDATION_FAILED'));
    });
  });

  it('T-04: luôn khóa lô có id nhỏ trước, dù phiếu ghi theo thứ tự nào', async () => {
    const [small, large] = [
      await seedLot(db, basics, { code: 'A', quantity: 0 }),
      await seedLot(db, basics, { code: 'B', quantity: 0 }),
    ].sort();
    const claim = (runner: QueryRunner, lotId: string) =>
      runner.query(`INSERT INTO stock_balances VALUES ($1, $2, 0)`, [basics.warehouseId, lotId]);
    const [other, probe] = [db.createQueryRunner(), db.createQueryRunner()];

    try {
      // Người khác đang giữ lô lớn, nên phiếu nhập phải dừng chờ ở lô đó.
      await other.startTransaction();
      await claim(other, large);
      const receipt = stock.receive({
        ...postBy(basics),
        lines: [large, small].map((lotId) => ({ lotId, quantity: 5 })),
      });
      while (
        !(await countRows(
          db,
          'pg_stat_activity',
          `wait_event_type = 'Lock' AND datname = current_database()`,
        ))
      )
        await sleep(10);

      // Lúc này phiếu phải giữ sẵn lô nhỏ. Nếu chưa giữ thì tức là nó khóa lô lớn trước.
      await probe.startTransaction();
      await probe.query(`SET LOCAL lock_timeout = '200ms'`);
      await expect(claim(probe, small)).rejects.toThrow('lock timeout');
      await probe.rollbackTransaction();

      await other.rollbackTransaction();
      await receipt;
      expect([await balance(small), await balance(large)]).toEqual([5, 5]);
    } finally {
      await Promise.all([other.release(), probe.release()]);
    }
  });

  it('20 phiếu nhập cùng lúc vào lô chưa từng có trong kho đều được cộng đủ', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 0 });
    const results = await times(20, () =>
      stock.receive({ ...postBy(basics), lines: [{ lotId, quantity: 3 }] }),
    );
    expect(errorsOf(results)).toEqual([]);
    expect(await balance(lotId)).toBe(60);
    expect(await mismatches()).toEqual([]);
  });

  it('kho hoặc sản phẩm ngừng dùng thì không nhập được', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 5 });
    const lines = [{ lotId, quantity: 1 }];
    await db.query(`UPDATE products SET is_active = false`);
    const receive = () => stock.receive({ ...postBy(basics), lines });
    await expect(receive()).rejects.toMatchObject(failed('INACTIVE'));
    // Hàng còn lại của sản phẩm ngừng dùng vẫn phải xuất ra được.
    await stock.issue({ ...postBy(basics), lines });

    await db.query(`UPDATE products SET is_active = true`);
    await db.query(`UPDATE warehouses SET is_active = false`);
    await expect(receive()).rejects.toMatchObject(failed('INACTIVE'));
  });

  it('đối soát chỉ ra đúng lô bị sửa tay trong database', async () => {
    const lotId = await seedLot(db, basics, { code: 'A', quantity: 10 });
    await db.query(`UPDATE stock_balances SET quantity = 7`);
    expect(await mismatches()).toEqual([
      expect.objectContaining({ lotId, lotCode: 'A', balance: 7, ledger: 10 }),
    ]);
  });
});
