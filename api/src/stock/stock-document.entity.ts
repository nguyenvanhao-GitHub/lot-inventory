import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export enum DocumentType {
  RECEIPT = 'RECEIPT',
  ISSUE = 'ISSUE',
  DISPOSAL = 'DISPOSAL',
  REVERSAL = 'REVERSAL',
}

@Entity('stock_documents')
export class StockDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Database tự sinh, ví dụ PK000123. */
  @Column({ insert: false, update: false })
  code: string;

  @Column({ type: 'varchar' })
  type: DocumentType;

  @Column({ name: 'warehouse_id', type: 'uuid' })
  warehouseId: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'idempotency_key' })
  idempotencyKey: string;

  /** SHA-256 của nội dung yêu cầu, để phát hiện dùng lại khóa cho nội dung khác. */
  @Column({ name: 'request_hash' })
  requestHash: string;

  @Column({ name: 'reverses_id', type: 'uuid', nullable: true })
  reversesId: string | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
