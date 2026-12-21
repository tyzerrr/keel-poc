import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import { z } from 'zod';
import type { schema } from './schema.ts';

export const DatabaseUrlSchema = z
  .string()
  .trim()
  .url('DATABASE_URL は有効な URL 形式で指定してください')
  .refine(
    (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
    'DATABASE_URL は postgres:// または postgresql:// で指定してください',
  )
  .brand<'DatabaseUrl'>();

export type DatabaseUrl = z.infer<typeof DatabaseUrlSchema>;

export type AppDatabase = NodePgDatabase<typeof schema>;

export type DatabaseClient = {
  readonly pool: Pool;
  readonly db: AppDatabase;
};
