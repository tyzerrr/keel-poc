import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://keel:keel@127.0.0.1:5439/poc_invoice';

export const pool = new Pool({ connectionString });
export const db = drizzle(pool, { schema });
export type AppDatabase = typeof db;
