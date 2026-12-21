import { PGlite } from '@electric-sql/pglite';
import {
  createKeelDatabase,
  createPostgresIdempotencyStore,
  createScopedRepo,
  hashIdempotencyPayload,
  IdempotencyResponseBodySchema,
  IdempotencyScopeSchema,
  IdempotencyStatusCodeSchema,
  newInvalidArgumentError,
  parseIdempotencyKey,
  parseTenantId,
  parseUserId,
  validateZodSchema,
} from '@keel/runtime';
import { RoleSchema } from '@poc/shared';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { errAsync } from 'neverthrow';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createPgliteDatabase } from './client.ts';
import { clientsTable, idempotencyKeysTable, schema } from './schema.ts';

const TENANT_A = parseTenantId('t_001')._unsafeUnwrap();
const TENANT_B = parseTenantId('t_002')._unsafeUnwrap();
const KEY_1 = parseIdempotencyKey('11111111-1111-4111-8111-111111111111')._unsafeUnwrap();
const SCOPE_CREATE = validateZodSchema(IdempotencyScopeSchema, 'POST:/api/clients')._unsafeUnwrap();
const HASH_A = hashIdempotencyPayload({
  method: 'POST',
  path: '/api/clients',
  bodyBytes: new TextEncoder().encode('{"companyName":"Alpha"}'),
});
const HASH_B = hashIdempotencyPayload({
  method: 'POST',
  path: '/api/clients',
  bodyBytes: new TextEncoder().encode('{"companyName":"Beta"}'),
});
const STATUS_CREATED = validateZodSchema(IdempotencyStatusCodeSchema, 201)._unsafeUnwrap();
const BODY_CREATED = validateZodSchema(
  IdempotencyResponseBodySchema,
  '{"id":"created"}',
)._unsafeUnwrap();

const DeletedAtRowSchema = z
  .object({
    deleted_at: z.union([z.string(), z.date()]).nullable(),
  })
  .strict()
  .readonly();

const ctxA = {
  tenantId: TENANT_A,
  userId: parseUserId('user-a')._unsafeUnwrap(),
  role: validateZodSchema(RoleSchema, 'admin')._unsafeUnwrap(),
};

const ctxB = {
  tenantId: TENANT_B,
  userId: parseUserId('user-b')._unsafeUnwrap(),
  role: validateZodSchema(RoleSchema, 'admin')._unsafeUnwrap(),
};

const openedClients: PGlite[] = [];

const openMigratedDatabase = async () => {
  const pglite = new PGlite();
  openedClients.push(pglite);
  const statements = await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema));
  for (const statement of statements) {
    await pglite.exec(statement);
  }
  const db = (await createPgliteDatabase(pglite))._unsafeUnwrap();
  return { pglite, db };
};

afterEach(async () => {
  const clients = openedClients.splice(0, openedClients.length);
  await Promise.all(clients.map((pglite) => pglite.close()));
});

describe('schema (idempotency_keys and transaction primitives)', () => {
  it('enforces acquire -> inProgress, complete -> replay/conflict, soft-delete release -> retry, and tenant isolation', async () => {
    const { pglite, db } = await openMigratedDatabase();
    const store = createPostgresIdempotencyStore(db, idempotencyKeysTable);

    const inputA = {
      tenantId: TENANT_A,
      scope: SCOPE_CREATE,
      key: KEY_1,
      requestHash: HASH_A,
    };
    const inputB = {
      tenantId: TENANT_B,
      scope: SCOPE_CREATE,
      key: KEY_1,
      requestHash: HASH_A,
    };

    expect((await store.acquire(inputA))._unsafeUnwrap()).toEqual({ kind: 'acquired' });
    expect((await store.acquire(inputA))._unsafeUnwrap()).toEqual({ kind: 'inProgress' });
    expect((await store.acquire(inputB))._unsafeUnwrap()).toEqual({ kind: 'acquired' });

    (
      await store.complete({
        ...inputA,
        status: STATUS_CREATED,
        body: BODY_CREATED,
      })
    )._unsafeUnwrap();

    expect((await store.acquire(inputA))._unsafeUnwrap()).toEqual({
      kind: 'replay',
      status: STATUS_CREATED,
      body: BODY_CREATED,
    });
    expect((await store.acquire({ ...inputA, requestHash: HASH_B }))._unsafeUnwrap()).toEqual({
      kind: 'conflict',
    });

    (await store.release(inputB))._unsafeUnwrap();
    const releasedRows = await pglite.query(
      'SELECT deleted_at FROM idempotency_keys WHERE tenant_id = $1',
      [TENANT_B],
    );
    expect(releasedRows.rows).toHaveLength(1);
    const releasedRow = validateZodSchema(DeletedAtRowSchema, releasedRows.rows[0])._unsafeUnwrap();
    expect(releasedRow.deleted_at).not.toBeNull();

    expect((await store.acquire(inputB))._unsafeUnwrap()).toEqual({ kind: 'acquired' });
  });

  it('rolls back Err inside readWriteTransaction and scopes lockById to the active tenant', async () => {
    const { db } = await openMigratedDatabase();
    const keelDb = createKeelDatabase(db);

    const rolledBack = await keelDb.readWriteTransaction(ctxA, (txCtx) =>
      createScopedRepo(keelDb(txCtx), txCtx, clientsTable)
        .insert({
          companyName: 'Rollback Corp',
          contactName: '担当',
          email: 'rollback@example.com',
        })
        .andThen(() => errAsync(newInvalidArgumentError('cancel'))),
    );
    expect(rolledBack._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect((await createScopedRepo(keelDb(ctxA), ctxA, clientsTable).count())._unsafeUnwrap()).toBe(
      0,
    );

    const inserted = (
      await createScopedRepo(keelDb(ctxA), ctxA, clientsTable).insert({
        companyName: 'Locked Corp',
        contactName: '担当',
        email: 'locked@example.com',
      })
    )._unsafeUnwrap();

    const lockedA = await keelDb.readWriteTransaction(ctxA, (txCtx) =>
      createScopedRepo(keelDb(txCtx), txCtx, clientsTable).lockById(inserted.id, {
        waitMode: 'noWait',
      }),
    );
    expect(lockedA._unsafeUnwrap().id).toBe(inserted.id);

    const lockedB = await keelDb.readWriteTransaction(ctxB, (txCtx) =>
      createScopedRepo(keelDb(txCtx), txCtx, clientsTable).lockById(inserted.id, {
        waitMode: 'noWait',
      }),
    );
    expect(lockedB._unsafeUnwrapErr().kind).toBe('NotFound');
  });
});
