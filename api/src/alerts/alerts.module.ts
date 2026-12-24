import { Controller, Get, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ManagerOnly } from '../auth/auth.decorators';

@ManagerOnly()
@Controller('alerts')
class AlertsController {
  constructor(private readonly dataSource: DataSource) {}

  /** Sản phẩm đang dưới mức tối thiểu. Cảnh báo tự đóng khi nhập đủ hàng. */
  @Get()
  open() {
    return this.dataSource.query<unknown[]>(
      `SELECT a.id, a.created_at AS "createdAt", p.id AS "productId", p.sku, p.name AS "productName",
              p.unit, p.min_stock AS "minStock",
              (SELECT coalesce(sum(b.quantity), 0)::int
               FROM lots l JOIN stock_balances b ON b.lot_id = l.id
               WHERE l.product_id = p.id) AS total
       FROM alerts a
       JOIN products p ON p.id = a.product_id
       WHERE a.resolved_at IS NULL
       ORDER BY a.created_at DESC`,
    );
  }
}

@Module({ controllers: [AlertsController] })
export class AlertsModule {}
