import { type InvalidArgumentError, validate } from '@keel/runtime';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Result } from 'neverthrow';
import { Pool } from 'pg';
import { type DatabaseClient, type DatabaseUrl, DatabaseUrlSchema } from './client.type.js';
import { schema } from './schema.js';

export const parseDatabaseUrl = (value: unknown): Result<DatabaseUrl, InvalidArgumentError> =>
  validate(DatabaseUrlSchema, value);

export const createDatabaseClient = (connectionString: DatabaseUrl): DatabaseClient => {
  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });
  return { pool, db };
};
