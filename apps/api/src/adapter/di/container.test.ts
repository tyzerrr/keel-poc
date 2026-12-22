import { PGlite } from '@electric-sql/pglite';
import {
  hashIdempotencyPayload,
  IdempotencyResponseBodySchema,
  IdempotencyScopeSchema,
  IdempotencyStatusCodeSchema,
  newInvalidArgumentError,
  parseIdempotencyKey,
  parseRecordId,
  parseRecordVersion,
  parseTenantId,
  parseUserId,
  validateZodSchema,
} from '@keel/runtime';
import { RoleSchema } from '@poc/shared';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { errAsync, okAsync } from 'neverthrow';
import { afterEach, describe, expect, it } from 'vitest';
import {
  parseClientListQuery,
  parseCreateClientInput,
  parseUpdateClientInput,
} from '../../domain/client/client.ts';
import { createDatabaseClient, createPgliteDatabase } from '../infrastructure/db/client.ts';
import { DatabaseUrlSchema } from '../infrastructure/db/client.type.ts';
import { schema } from '../infrastructure/db/schema.ts';
import { createAppContainer, createUnavailableAppContainer } from './container.ts';

const ctx = {
  tenantId: parseTenantId('t_001')._unsafeUnwrap(),
  userId: parseUserId('u_001')._unsafeUnwrap(),
  role: validateZodSchema(RoleSchema, 'admin')._unsafeUnwrap(),
};

const CLIENT_ID = parseRecordId('11111111-1111-4111-8111-111111111111')._unsafeUnwrap();
const VERSION = parseRecordVersion(1)._unsafeUnwrap();
const KEY_1 = parseIdempotencyKey('11111111-1111-4111-8111-111111111111')._unsafeUnwrap();
const SCOPE_CREATE = validateZodSchema(IdempotencyScopeSchema, 'POST:/api/clients')._unsafeUnwrap();
const REQUEST_HASH = hashIdempotencyPayload({
  method: 'POST',
  path: '/api/clients',
  bodyBytes: new Uint8Array(),
});
const STATUS_CREATED = validateZodSchema(IdempotencyStatusCodeSchema, 201)._unsafeUnwrap();
const RESPONSE_BODY = validateZodSchema(IdempotencyResponseBodySchema, '{}')._unsafeUnwrap();

const unusedDatabaseUrl = validateZodSchema(
  DatabaseUrlSchema,
  'postgresql://keel:keel@127.0.0.1:5439/poc_invoice',
)._unsafeUnwrap();

const openedClients: PGlite[] = [];

const newClientInput = (companyName: string) =>
  parseCreateClientInput({
    companyName,
    contactName: '山田太郎',
    email: 'yamada@example.com',
  })._unsafeUnwrap();

const openMigratedContainer = async () => {
  const pglite = new PGlite();
  openedClients.push(pglite);
  const statements = await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema));
  for (const statement of statements) {
    await pglite.exec(statement);
  }
  const db = (await createPgliteDatabase(pglite))._unsafeUnwrap();
  return createAppContainer(db);
};

afterEach(async () => {
  const clients = openedClients.splice(0, openedClients.length);
  await Promise.all(clients.map((pglite) => pglite.close()));
});

describe('createUnavailableAppContainer', () => {
  it('returns Unavailable for every repository, idempotency store, and database transaction method', async () => {
    const container = createUnavailableAppContainer();
    const query = parseClientListQuery({})._unsafeUnwrap();
    const createInput = newClientInput('株式会社サンプル');
    const updateInput = parseUpdateClientInput({
      version: 1,
      companyName: '株式会社サンプル',
      contactName: '山田太郎',
      email: 'yamada@example.com',
    })._unsafeUnwrap();
    const keyInput = {
      tenantId: ctx.tenantId,
      scope: SCOPE_CREATE,
      key: KEY_1,
      requestHash: REQUEST_HASH,
    };

    expect((await container.clientRepository.list(ctx, query))._unsafeUnwrapErr().kind).toBe(
      'Unavailable',
    );
    expect((await container.clientRepository.count(ctx, query))._unsafeUnwrapErr().kind).toBe(
      'Unavailable',
    );
    expect(
      (await container.clientRepository.findById(ctx, CLIENT_ID))._unsafeUnwrapErr().kind,
    ).toBe('Unavailable');
    expect(
      (await container.clientRepository.create(ctx, createInput))._unsafeUnwrapErr().kind,
    ).toBe('Unavailable');
    expect(
      (await container.clientRepository.update(ctx, CLIENT_ID, updateInput))._unsafeUnwrapErr()
        .kind,
    ).toBe('Unavailable');
    expect(
      (await container.clientRepository.delete(ctx, CLIENT_ID, VERSION))._unsafeUnwrapErr().kind,
    ).toBe('Unavailable');
    expect((await container.idempotencyStore.acquire(keyInput))._unsafeUnwrapErr().kind).toBe(
      'Unavailable',
    );
    expect(
      (
        await container.idempotencyStore.complete({
          ...keyInput,
          status: STATUS_CREATED,
          body: RESPONSE_BODY,
        })
      )._unsafeUnwrapErr().kind,
    ).toBe('Unavailable');
    expect((await container.idempotencyStore.release(keyInput))._unsafeUnwrapErr().kind).toBe(
      'Unavailable',
    );
    expect(
      (
        await container.db.readOnlyTransaction(ctx, () =>
          errAsync(newInvalidArgumentError('unused')),
        )
      )._unsafeUnwrapErr().kind,
    ).toBe('Unavailable');
    expect(
      (
        await container.db.readWriteTransaction(ctx, () =>
          errAsync(newInvalidArgumentError('unused')),
        )
      )._unsafeUnwrapErr().kind,
    ).toBe('Unavailable');
  });
});

describe('createAppContainer', () => {
  it('wires db, repository, and idempotency store without querying the database', async () => {
    const { pool, db } = createDatabaseClient(unusedDatabaseUrl);
    const container = createAppContainer(db);
    expect(typeof container.db.readOnlyTransaction).toBe('function');
    expect(typeof container.db.readWriteTransaction).toBe('function');
    expect(typeof container.clientRepository.list).toBe('function');
    expect(typeof container.clientRepository.count).toBe('function');
    expect(typeof container.clientRepository.findById).toBe('function');
    expect(typeof container.clientRepository.create).toBe('function');
    expect(typeof container.clientRepository.update).toBe('function');
    expect(typeof container.clientRepository.delete).toBe('function');
    expect(typeof container.idempotencyStore.acquire).toBe('function');
    expect(typeof container.idempotencyStore.complete).toBe('function');
    expect(typeof container.idempotencyStore.release).toBe('function');
    await pool.end();
  });

  it('commits multi-write transactions, rolls back Err, enforces readOnly, and rejects nested transactions', async () => {
    const container = await openMigratedContainer();

    const poolCreated = (
      await container.clientRepository.create(ctx, newClientInput('Pool Direct'))
    )._unsafeUnwrap();
    expect(poolCreated.companyName).toBe('Pool Direct');

    const committed = await container.db.readWriteTransaction(ctx, (txCtx) =>
      container.clientRepository
        .create(txCtx, newClientInput('Commit One'))
        .andThen((first) =>
          container.clientRepository
            .create(txCtx, newClientInput('Commit Two'))
            .map((second) => ({ first, second })),
        ),
    );
    expect(committed._unsafeUnwrap().second.companyName).toBe('Commit Two');

    const rolledBack = await container.db.readWriteTransaction(ctx, (txCtx) =>
      container.clientRepository
        .create(txCtx, newClientInput('Rolled Back'))
        .andThen(() => errAsync(newInvalidArgumentError('abort tx'))),
    );
    expect(rolledBack._unsafeUnwrapErr().kind).toBe('InvalidArgument');

    const listQuery = parseClientListQuery({ page: 1, limit: 20, q: '' })._unsafeUnwrap();
    const readOnlyResult = await container.db.readOnlyTransaction(ctx, (txCtx) =>
      container.clientRepository
        .list(txCtx, listQuery)
        .andThen((items) =>
          container.clientRepository.count(txCtx, listQuery).map((total) => ({ items, total })),
        ),
    );
    expect(readOnlyResult._unsafeUnwrap().total).toBe(3);

    const writeInReadOnly = await container.db.readOnlyTransaction(ctx, (txCtx) =>
      container.clientRepository.create(txCtx, newClientInput('Forbidden Write')),
    );
    expect(writeInReadOnly._unsafeUnwrapErr().kind).toBe('Internal');

    const nestedInRw = await container.db.readWriteTransaction(ctx, (txCtx) =>
      container.db.readWriteTransaction(txCtx, () => okAsync('never')),
    );
    const nestedInRo = await container.db.readOnlyTransaction(ctx, (txCtx) =>
      container.db.readOnlyTransaction(txCtx, () => okAsync('never')),
    );
    expect(nestedInRw._unsafeUnwrapErr().kind).toBe('Internal');
    expect(nestedInRo._unsafeUnwrapErr().kind).toBe('Internal');

    const listed = (await container.clientRepository.list(ctx, listQuery))._unsafeUnwrap();
    expect(listed.map((row) => row.companyName).toSorted()).toEqual([
      'Commit One',
      'Commit Two',
      'Pool Direct',
    ]);
  });
});
