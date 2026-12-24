import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ManagerOnly } from '../auth/auth.decorators';
import {
  CreateLotDto,
  CreateProductDto,
  CreateWarehouseDto,
  SearchLotsQuery,
  SearchQuery,
  UpdateProductDto,
  UpdateWarehouseDto,
} from './catalog.dto';
import { CatalogService } from './catalog.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@Query() query: SearchQuery) {
    return this.catalog.listProducts(query);
  }

  @ManagerOnly()
  @Post()
  create(@Body() body: CreateProductDto) {
    return this.catalog.createProduct(body);
  }

  @ManagerOnly()
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateProductDto) {
    return this.catalog.updateProduct(id, body);
  }
}

@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  list(@Query() query: SearchQuery) {
    return this.catalog.listWarehouses(query);
  }

  @ManagerOnly()
  @Post()
  create(@Body() body: CreateWarehouseDto) {
    return this.catalog.createWarehouse(body);
  }

  @ManagerOnly()
  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateWarehouseDto) {
    return this.catalog.updateWarehouse(id, body);
  }
}

@Controller('lots')
export class LotsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get()
  search(@Query() query: SearchLotsQuery) {
    return this.catalog.searchLots(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.getLot(id);
  }

  @Post()
  create(@Body() body: CreateLotDto) {
    return this.catalog.createLot(body);
  }
}
