import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LotsController, ProductsController, WarehousesController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { Lot } from './lot.entity';
import { Product } from './product.entity';
import { Warehouse } from './warehouse.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Product, Warehouse, Lot])],
  controllers: [ProductsController, WarehousesController, LotsController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
