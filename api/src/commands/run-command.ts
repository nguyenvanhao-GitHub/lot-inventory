import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { requireEnv } from '../config/env';
import { databaseOptions } from '../database/database.options';

/** Mở database, chạy một việc rồi thoát với mã lỗi đúng. */
export function runCommand(work: (dataSource: DataSource) => Promise<void>): void {
  const main = async (): Promise<void> => {
    const dataSource = new DataSource(databaseOptions(requireEnv('DATABASE_URL')));
    await dataSource.initialize();
    try {
      await work(dataSource);
    } finally {
      await dataSource.destroy();
    }
  };
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
