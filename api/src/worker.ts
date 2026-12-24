import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { requireEnv } from './config/env';
import { databaseOptions } from './database/database.options';
import { Worker } from './messaging/worker';

async function main(): Promise<void> {
  const dataSource = new DataSource(databaseOptions(requireEnv('DATABASE_URL')));
  await dataSource.initialize();
  const worker = new Worker(dataSource, { rabbitUrl: requireEnv('RABBITMQ_URL') });
  worker.start();

  const shutdown = async (): Promise<void> => {
    new Logger('Worker').log('Đang dừng, chờ xử lý xong các tin dở');
    await worker.stop();
    await dataSource.destroy();
  };
  process.once('SIGTERM', () => void shutdown());
  process.once('SIGINT', () => void shutdown());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
