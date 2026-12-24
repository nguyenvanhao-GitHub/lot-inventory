import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Product } from './product.entity';

@Entity('lots')
export class Lot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ name: 'lot_code' })
  lotCode: string;

  /** Chuỗi YYYY-MM-DD, null nếu hàng không có hạn. Không dùng Date để tránh lệch múi giờ. */
  @Column({ name: 'expires_on', type: 'date', nullable: true })
  expiresOn: string | null;
}
