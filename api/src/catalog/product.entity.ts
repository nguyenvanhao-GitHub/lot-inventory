import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  sku: string;

  @Column()
  name: string;

  /** Đơn vị nhỏ nhất: cái, hộp, chai... (BR-09) */
  @Column()
  unit: string;

  @Column({ name: 'min_stock', type: 'int', default: 0 })
  minStock: number;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;
}
