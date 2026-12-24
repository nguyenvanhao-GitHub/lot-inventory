import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertsModule } from './alerts/alerts.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { requireEnv } from './config/env';
import { databaseOptions } from './database/database.options';
import { HealthController } from './health/health.controller';
import { ReportsModule } from './reports/reports.module';
import { StockModule } from './stock/stock.module';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({ useFactory: () => databaseOptions(requireEnv('DATABASE_URL')) }),
    AuthModule,
    CatalogModule,
    StockModule,
    ReportsModule,
    AlertsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
