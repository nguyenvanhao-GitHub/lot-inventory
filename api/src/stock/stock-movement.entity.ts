import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** Một dòng sổ. Chỉ được thêm, database chặn sửa và xóa (BR-02). */
@Entity('stock_movements')
export class StockMovement {
  /** bigint của PostgreSQL được đọc ra dạng chuỗi. */
  @PrimaryColumn({ type: 'bigint', insert: false })
  id: string;

  @Column({ name: 'document_id', type: 'uuid' })
  documentId: string;

  @Column({ name: 'warehouse_id', type: 'uuid' })
  warehouseId: string;

  @Column({ name: 'lot_id', type: 'uuid' })
  lotId: string;

  /** Dương là nhập, âm là xuất. */
  @Column({ type: 'int' })
  quantity: number;

  @Column({ name: 'balance_after', type: 'int' })
  balanceAfter: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
