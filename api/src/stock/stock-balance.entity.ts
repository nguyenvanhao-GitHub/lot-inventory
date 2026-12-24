import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Tồn hiện tại của một lô ở một kho. Luôn bằng tổng các dòng sổ tương ứng (BR-03). */
@Entity('stock_balances')
export class StockBalance {
  @PrimaryColumn({ name: 'warehouse_id', type: 'uuid' })
  warehouseId: string;

  @PrimaryColumn({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  @Column({ type: 'int' })
  quantity: number;
}
