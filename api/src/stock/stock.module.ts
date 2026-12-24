import { Module } from '@nestjs/common';
import { StockQueryService } from './stock-query.service';
import { StockController } from './stock.controller';
import { StockService } from './stock.service';

@Module({
  controllers: [StockController],
  providers: [StockService, StockQueryService],
  exports: [StockService],
})
export class StockModule {}
