import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { requireEnv } from '../config/env';
import { databaseOptions } from './database.options';

/** Chỉ dùng cho lệnh `npm run migration:*`. */
export default new DataSource(databaseOptions(requireEnv('DATABASE_URL')));
