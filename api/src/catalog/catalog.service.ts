import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DomainError } from '../common/domain-error';
import { likePattern } from '../common/validators';
import { emitEvent } from '../messaging/outbox';
import {
  CreateLotDto,
  CreateProductDto,
  CreateWarehouseDto,
  SearchLotsQuery,
  SearchQuery,
  UpdateProductDto,
  UpdateWarehouseDto,
} from './catalog.dto';
import { Lot } from './lot.entity';
import { Product } from './product.entity';
import { Warehouse } from './warehouse.entity';

const LIST_LIMIT = 200;

@Injectable()
export class CatalogService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(Warehouse) private readonly warehouses: Repository<Warehouse>,
    @InjectRepository(Lot) private readonly lots: Repository<Lot>,
  ) {}

  // ---- Sản phẩm ----

  listProducts({ q, includeInactive }: SearchQuery): Promise<Product[]> {
    const query = this.products.createQueryBuilder('p').orderBy('p.name').limit(LIST_LIMIT);
    if (!includeInactive) query.andWhere('p.is_active');
    if (q) query.andWhere('(p.name ILIKE :q OR p.sku ILIKE :q)', { q: likePattern(q) });
    return query.getMany();
  }

  createProduct(dto: CreateProductDto): Promise<Product> {
    return this.dataSource.transaction(async (manager) => {
      const product = await manager.save(manager.create(Product, dto));
      // Sản phẩm mới chưa có hàng, nên nếu có mức tối thiểu thì phải cảnh báo ngay.
      await emitEvent(manager, 'product.updated', { productIds: [product.id] });
      return product;
    });
  }

  async updateProduct(id: string, dto: UpdateProductDto): Promise<Product> {
    return this.dataSource.transaction(async (manager) => {
      const product = await manager.findOneBy(Product, { id });
      if (!product) throw new DomainError('NOT_FOUND', 'Không có sản phẩm này');
      const saved = await manager.save(Product, { ...product, ...withoutUndefined(dto) });
      // Hai trường này quyết định sản phẩm có bị cảnh báo thiếu hàng hay không.
      if (saved.minStock !== product.minStock || saved.isActive !== product.isActive) {
        await emitEvent(manager, 'product.updated', { productIds: [id] });
      }
      return saved;
    });
  }

  // ---- Kho ----

  listWarehouses({ includeInactive }: SearchQuery): Promise<Warehouse[]> {
    return this.warehouses.find({
      where: includeInactive ? {} : { isActive: true },
      order: { code: 'ASC' },
    });
  }

  createWarehouse(dto: CreateWarehouseDto): Promise<Warehouse> {
    return this.warehouses.save(this.warehouses.create(dto));
  }

  async updateWarehouse(id: string, dto: UpdateWarehouseDto): Promise<Warehouse> {
    const warehouse = await this.warehouses.findOneBy({ id });
    if (!warehouse) throw new DomainError('NOT_FOUND', 'Không có kho này');
    return this.warehouses.save({ ...warehouse, ...withoutUndefined(dto) });
  }

  // ---- Lô ----

  searchLots({ q, productId }: SearchLotsQuery): Promise<Lot[]> {
    const query = this.lots
      .createQueryBuilder('l')
      .innerJoinAndSelect('l.product', 'p')
      .orderBy('l.lot_code')
      .limit(50);
    if (productId) query.andWhere('l.product_id = :productId', { productId });
    if (q) {
      query.andWhere('(l.lot_code ILIKE :q OR p.name ILIKE :q OR p.sku ILIKE :q)', {
        q: likePattern(q),
      });
    }
    return query.getMany();
  }

  async getLot(id: string): Promise<Lot> {
    const lot = await this.lots.findOne({ where: { id }, relations: { product: true } });
    if (!lot) throw new DomainError('NOT_FOUND', 'Không có lô này');
    return lot;
  }

  async createLot({ productId, lotCode, expiresOn }: CreateLotDto): Promise<Lot> {
    const product = await this.products.findOneBy({ id: productId });
    if (!product) throw new DomainError('NOT_FOUND', 'Không có sản phẩm này');
    if (!product.isActive) throw new DomainError('INACTIVE', 'Sản phẩm này đã ngừng dùng');
    const { id } = await this.lots.save(
      this.lots.create({ productId, lotCode, expiresOn: expiresOn ?? null }),
    );
    return this.getLot(id);
  }
}

function withoutUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
