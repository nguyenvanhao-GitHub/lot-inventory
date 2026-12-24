import { Controller, Get, Query } from '@nestjs/common';
import { IsOptional, IsUUID } from 'class-validator';
import { ManagerOnly } from '../auth/auth.decorators';
import { Day } from '../common/validators';
import { ReportsService } from './reports.service';

class StockFlowQuery {
  @Day()
  from: string;

  @Day()
  to: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;
}

@ManagerOnly()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('stock-flow')
  stockFlow(@Query() { from, to, warehouseId }: StockFlowQuery) {
    return this.reports.stockFlow(from, to, warehouseId);
  }

  @Get('reconciliation')
  reconcile() {
    return this.reports.reconcile();
  }
}
