import { DataSource } from 'typeorm';
import {
  balanceOf,
  Basics,
  clearData,
  openTestDatabase,
  seedBasics,
  seedLot,
} from './support/test-database';

describe('Ràng buộc trong database', () => {
  let db: DataSource;
  let basics: Basics;
  let lotId: string;

  beforeAll(async () => {
    db = await openTestDatabase();
  });
  afterAll(() => db.destroy());
  beforeEach(async () => {
    await clearData(db);
    basics = await seedBasics(db);
    lotId = await seedLot(db, basics, { code: 'A', quantity: 10 });
  });

  it('BR-01: không cho tồn xuống dưới 0', async () => {
    const update = db.query(`UPDATE stock_balances SET quantity = quantity - 11`);
    await expect(update).rejects.toMatchObject({ code: '23514' });
    expect(await balanceOf(db, basics.warehouseId, lotId)).toBe(10);
  });

  it.each([`UPDATE stock_movements SET quantity = 99`, `DELETE FROM stock_movements`])(
    'T-08: không cho %s',
    async (sql) => {
      await expect(db.query(sql)).rejects.toThrow('chỉ được thêm dòng');
    },
  );

  it('FR-04: mã lô không trùng trong cùng sản phẩm', async () => {
    const again = seedLot(db, basics, { code: 'A', quantity: 1 });
    await expect(again).rejects.toMatchObject({ code: '23505' });
  });

  it('BR-06: phiếu xuất hủy bắt buộc có lý do', async () => {
    const insert = db.query(
      `INSERT INTO stock_documents (type, warehouse_id, note, idempotency_key, request_hash, created_by)
       VALUES ('DISPOSAL', $1, '  ', 'k', repeat('0', 64), $2)`,
      [basics.warehouseId, basics.userId],
    );
    await expect(insert).rejects.toMatchObject({ code: '23514' });
  });
});
