import { DataSourceOptions } from 'typeorm';
import { Lot } from '../catalog/lot.entity';
import { Product } from '../catalog/product.entity';
import { Warehouse } from '../catalog/warehouse.entity';
import { StockBalance } from '../stock/stock-balance.entity';
import { StockDocument } from '../stock/stock-document.entity';
import { StockMovement } from '../stock/stock-movement.entity';
import { User } from '../users/user.entity';
import { Init1798000000000 } from './migrations/1798000000000-init';
import { EventsAndReports1798100000000 } from './migrations/1798100000000-events-and-reports';

/** Dùng chung cho ứng dụng, lệnh migration và test. */
export function databaseOptions(url: string) {
  return {
    type: 'postgres',
    url,
    poolSize: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    entities: [User, Product, Warehouse, Lot, StockDocument, StockBalance, StockMovement],
    migrations: [Init1798000000000, EventsAndReports1798100000000],
    // Không bao giờ bật: TypeORM có thể tự sửa bảng và làm mất dữ liệu.
    synchronize: false,
  } satisfies DataSourceOptions;
}
