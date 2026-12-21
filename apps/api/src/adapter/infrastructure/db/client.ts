import type { PGlite } from '@electric-sql/pglite';
import {
  type InternalError,
  type InvalidArgumentError,
  newInternalError,
  validateZodSchema,
} from '@keel/runtime';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { type Result, ResultAsync } from 'neverthrow';
import { Pool } from 'pg';
import { type DatabaseClient, type DatabaseUrl, DatabaseUrlSchema } from './client.type.ts';
import { schema } from './schema.ts';

export const parseDatabaseUrl = (value: unknown): Result<DatabaseUrl, InvalidArgumentError> =>
  validateZodSchema(DatabaseUrlSchema, value);

export const createDatabaseClient = (connectionString: DatabaseUrl): DatabaseClient => {
  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });
  return { pool, db };
};

export const createPgliteDatabase = (
  client: PGlite,
): ResultAsync<PgliteDatabase<typeof schema>, InternalError> =>
  ResultAsync.fromPromise(
    import('drizzle-orm/pglite').then(({ drizzle: createPgliteDrizzle }) =>
      createPgliteDrizzle(client, { schema }),
    ),
    newInternalError,
  );
