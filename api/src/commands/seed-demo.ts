import { randomUUID } from 'crypto';
import { hashPassword } from '../auth/password';
import { Lot } from '../catalog/lot.entity';
import { Product } from '../catalog/product.entity';
import { Warehouse } from '../catalog/warehouse.entity';
import { addDays, businessDay } from '../common/clock';
import { isProduction, requireEnv } from '../config/env';
import { StockService } from '../stock/stock.service';
import { User, UserRole } from '../users/user.entity';
import { runCommand } from './run-command';

/** Dữ liệu mẫu. Hạn dùng tính theo ngày chạy lệnh, nên luôn có lô sắp hết hạn để xem. */
const PRODUCTS = [
  { sku: 'SUA-TT-180', name: 'Sữa tiệt trùng 180 ml', unit: 'hộp', minStock: 200 },
  { sku: 'SUA-CHUA-100', name: 'Sữa chua 100 g', unit: 'hộp', minStock: 150 },
  { sku: 'NUOC-SUOI-500', name: 'Nước suối 500 ml', unit: 'chai', minStock: 300 },
  { sku: 'MI-GOI-75', name: 'Mì gói 75 g', unit: 'gói', minStock: 100 },
  { sku: 'KHAY-NHUA-L', name: 'Khay nhựa cỡ lớn', unit: 'cái', minStock: 50 },
];

/** [kho, SKU, mã lô, số ngày tới hạn, số lượng]. null: không có hạn. */
const STOCK: [string, string, string, number | null, number][] = [
  ['HN', 'SUA-TT-180', 'ST-2601', 12, 180],
  ['HN', 'SUA-TT-180', 'ST-2602', 75, 480],
  ['HN', 'SUA-TT-180', 'ST-2603', 160, 600],
  ['HN', 'SUA-CHUA-100', 'SC-2601', -2, 24],
  ['HN', 'SUA-CHUA-100', 'SC-2602', 18, 160],
  ['HN', 'NUOC-SUOI-500', 'NS-2601', 320, 900],
  ['HN', 'MI-GOI-75', 'MG-2601', 95, 260],
  ['HN', 'KHAY-NHUA-L', 'KN-01', null, 35],
  ['HY', 'SUA-TT-180', 'ST-2602', 75, 120],
  ['HY', 'NUOC-SUOI-500', 'NS-2601', 320, 240],
  ['HY', 'MI-GOI-75', 'MG-2602', 140, 180],
];

runCommand(async (dataSource) => {
  if (isProduction() && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Không nạp dữ liệu mẫu trên production. Nếu đây là bản demo: ALLOW_DEMO_SEED=true',
    );
  }
  const { manager } = dataSource;
  if (await manager.count(User)) {
    console.log('Database đã có dữ liệu, không nạp dữ liệu mẫu.');
    return;
  }

  const passwordHash = await hashPassword(requireEnv('DEMO_PASSWORD'));
  const [keeper] = await manager.save(User, [
    { email: 'thukho@demo.vn', fullName: 'Trần Thị Kho', role: UserRole.KEEPER, passwordHash },
    { email: 'quanly@demo.vn', fullName: 'Lê Văn Quản', role: UserRole.MANAGER, passwordHash },
  ]);
  const warehouses = await manager.save(Warehouse, [
    { code: 'HN', name: 'Kho Hà Nội' },
    { code: 'HY', name: 'Kho Hưng Yên' },
  ]);
  const products = await manager.save(Product, PRODUCTS);

  const today = businessDay();
  const lots = new Map<string, Lot>();
  for (const [, sku, lotCode, days] of STOCK) {
    if (lots.has(lotCode)) continue;
    const productId = products.find((product) => product.sku === sku)!.id;
    const expiresOn = days === null ? null : addDays(today, days);
    lots.set(lotCode, await manager.save(Lot, { productId, lotCode, expiresOn }));
  }

  // Nhập kho qua đúng StockService, nên sổ, tồn và sự kiện đều khớp như khi dùng thật.
  const stock = new StockService(dataSource);
  const post = (code: string) => ({
    warehouseId: warehouses.find((warehouse) => warehouse.code === code)!.id,
    userId: keeper.id,
    idempotencyKey: randomUUID(),
  });
  for (const { code } of warehouses) {
    const lines = STOCK.filter(([warehouse]) => warehouse === code).map(
      ([, , lotCode, , quantity]) => ({
        lotId: lots.get(lotCode)!.id,
        quantity,
      }),
    );
    await stock.receive({ ...post(code), lines, note: 'Nhập hàng đầu kỳ' });
  }
  await stock.issue({
    ...post('HN'),
    note: 'Xuất cho đơn 1024',
    lines: [
      { lotId: lots.get('ST-2601')!.id, quantity: 60 },
      { lotId: lots.get('SC-2602')!.id, quantity: 30 },
    ],
  });
  console.log('Đã nạp dữ liệu mẫu. Tài khoản: thukho@demo.vn và quanly@demo.vn');
});
