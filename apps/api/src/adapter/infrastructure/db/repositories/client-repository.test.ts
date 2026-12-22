import { PGlite } from '@electric-sql/pglite';
import {
  createKeelDatabase,
  newInvalidArgumentError,
  parseRecordId,
  parseRecordVersion,
  parseTenantId,
  parseUserId,
  validateZodSchema,
} from '@keel/runtime';
import { RoleSchema } from '@poc/shared';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { errAsync } from 'neverthrow';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  parseClientListQuery,
  parseCreateClientInput,
  parseUpdateClientInput,
} from '../../../../domain/client/client.ts';
import { createPgliteDatabase } from '../client.ts';
import { schema } from '../schema.ts';
import { createClientRepository } from './client-repository.ts';

const ID_PERCENT = parseRecordId('11111111-1111-4111-8111-111111111111')._unsafeUnwrap();
const ID_PERCENT_X = parseRecordId('22222222-2222-4222-8222-222222222222')._unsafeUnwrap();
const ID_UNDERSCORE = parseRecordId('33333333-3333-4333-8333-333333333333')._unsafeUnwrap();
const ID_UNDERSCORE_X = parseRecordId('44444444-4444-4444-8444-444444444444')._unsafeUnwrap();
const ID_BACKSLASH = parseRecordId('55555555-5555-4555-8555-555555555555')._unsafeUnwrap();
const ID_ARCHIVED = parseRecordId('66666666-6666-4666-8666-666666666666')._unsafeUnwrap();
const ID_TENANT_B = parseRecordId('77777777-7777-4777-8777-777777777777')._unsafeUnwrap();
const ID_CORRUPTED = parseRecordId('88888888-8888-4888-8888-888888888888')._unsafeUnwrap();

const BACKSLASH_NAME = 'a\\b';

const DeletedAtRowSchema = z
  .object({
    deleted_at: z.union([z.string(), z.date()]).nullable(),
  })
  .strict()
  .readonly();

const ctxA = {
  tenantId: parseTenantId('t_001')._unsafeUnwrap(),
  userId: parseUserId('user-a')._unsafeUnwrap(),
  role: validateZodSchema(RoleSchema, 'admin')._unsafeUnwrap(),
};
const ctxB = {
  tenantId: parseTenantId('t_002')._unsafeUnwrap(),
  userId: parseUserId('user-b')._unsafeUnwrap(),
  role: validateZodSchema(RoleSchema, 'admin')._unsafeUnwrap(),
};

const openedClients: PGlite[] = [];

const insertClient = async (
  pglite: PGlite,
  row: {
    readonly id: string;
    readonly tenantId: string;
    readonly companyName: string;
    readonly updatedAt: string;
    readonly deletedAt: string | null;
  },
) => {
  await pglite.query(
    `INSERT INTO clients (
      id, tenant_id, version, created_at, updated_at, deleted_at, company_name, contact_name, email
    ) VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8)`,
    [
      row.id,
      row.tenantId,
      '2026-03-01T00:00:00.000Z',
      row.updatedAt,
      row.deletedAt,
      row.companyName,
      '担当者',
      'user@example.com',
    ],
  );
};

const openRepository = async () => {
  const pglite = new PGlite();
  openedClients.push(pglite);
  const statements = await generateMigration(generateDrizzleJson({}), generateDrizzleJson(schema));
  for (const statement of statements) {
    await pglite.exec(statement);
  }
  await insertClient(pglite, {
    id: ID_PERCENT,
    tenantId: 't_001',
    companyName: '100% Corp',
    updatedAt: '2026-04-05T00:00:00.000Z',
    deletedAt: null,
  });
  await insertClient(pglite, {
    id: ID_PERCENT_X,
    tenantId: 't_001',
    companyName: '100X Corp',
    updatedAt: '2026-04-04T00:00:00.000Z',
    deletedAt: null,
  });
  await insertClient(pglite, {
    id: ID_UNDERSCORE,
    tenantId: 't_001',
    companyName: 'a_b',
    updatedAt: '2026-04-03T00:00:00.000Z',
    deletedAt: null,
  });
  await insertClient(pglite, {
    id: ID_UNDERSCORE_X,
    tenantId: 't_001',
    companyName: 'axb',
    updatedAt: '2026-04-02T00:00:00.000Z',
    deletedAt: null,
  });
  await insertClient(pglite, {
    id: ID_BACKSLASH,
    tenantId: 't_001',
    companyName: BACKSLASH_NAME,
    updatedAt: '2026-04-01T00:00:00.000Z',
    deletedAt: null,
  });
  await insertClient(pglite, {
    id: ID_ARCHIVED,
    tenantId: 't_001',
    companyName: '100% Archived',
    updatedAt: '2026-04-06T00:00:00.000Z',
    deletedAt: '2026-04-06T00:00:00.000Z',
  });
  await insertClient(pglite, {
    id: ID_TENANT_B,
    tenantId: 't_002',
    companyName: '100% Corp',
    updatedAt: '2026-04-07T00:00:00.000Z',
    deletedAt: null,
  });
  const rawDatabase = (await createPgliteDatabase(pglite))._unsafeUnwrap();
  const database = createKeelDatabase(rawDatabase);
  return { pglite, database, rawDatabase, repo: createClientRepository(database) };
};

afterEach(async () => {
  const clients = openedClients.splice(0, openedClients.length);
  await Promise.all(clients.map((pglite) => pglite.close()));
});

describe('createClientRepository', () => {
  it('treats % as a literal and excludes other tenants and soft-deleted rows', async () => {
    const { repo } = await openRepository();
    const query = parseClientListQuery({ q: '100%' })._unsafeUnwrap();
    expect(
      (await repo.list(ctxA, query))._unsafeUnwrap().map((client) => client.companyName),
    ).toEqual(['100% Corp']);
    expect((await repo.count(ctxA, query))._unsafeUnwrap()).toBe(1);
  });

  it('treats _ as a literal search character', async () => {
    const { repo } = await openRepository();
    const query = parseClientListQuery({ q: 'a_b' })._unsafeUnwrap();
    expect(
      (await repo.list(ctxA, query))._unsafeUnwrap().map((client) => client.companyName),
    ).toEqual(['a_b']);
    expect((await repo.count(ctxA, query))._unsafeUnwrap()).toBe(1);
  });

  it('treats backslash as a literal search character', async () => {
    const { repo } = await openRepository();
    const query = parseClientListQuery({ q: BACKSLASH_NAME })._unsafeUnwrap();
    expect(
      (await repo.list(ctxA, query))._unsafeUnwrap().map((client) => client.companyName),
    ).toEqual([BACKSLASH_NAME]);
    expect((await repo.count(ctxA, query))._unsafeUnwrap()).toBe(1);
  });

  it('lists active caller-tenant rows by updatedAt descending when q is empty', async () => {
    const { repo } = await openRepository();
    const query = parseClientListQuery({})._unsafeUnwrap();
    const listed = (await repo.list(ctxA, query))._unsafeUnwrap();
    expect(listed.map((client) => client.companyName)).toEqual([
      '100% Corp',
      '100X Corp',
      'a_b',
      'axb',
      BACKSLASH_NAME,
    ]);
    expect((await repo.count(ctxA, query))._unsafeUnwrap()).toBe(listed.length);
  });

  it('paginates active caller-tenant rows and reports the unpaged count', async () => {
    const { repo } = await openRepository();
    const query = parseClientListQuery({ page: 2, limit: 2 })._unsafeUnwrap();
    const listed = (await repo.list(ctxA, query))._unsafeUnwrap();
    expect(listed.map((client) => client.companyName)).toEqual(['a_b', 'axb']);
    expect((await repo.count(ctxA, query))._unsafeUnwrap()).toBe(5);
  });

  it('returns Aborted for stale update and delete versions', async () => {
    const { repo } = await openRepository();
    const stale = parseRecordVersion(9)._unsafeUnwrap();
    const updateInput = parseUpdateClientInput({
      version: 9,
      companyName: '更新失敗',
      contactName: '担当者',
      email: 'user@example.com',
    })._unsafeUnwrap();

    const updated = await repo.update(ctxA, ID_PERCENT, updateInput);
    expect(updated.isErr()).toBe(true);
    expect(updated._unsafeUnwrapErr().kind).toBe('Aborted');

    const deleted = await repo.delete(ctxA, ID_PERCENT, stale);
    expect(deleted.isErr()).toBe(true);
    expect(deleted._unsafeUnwrapErr().kind).toBe('Aborted');

    const current = (await repo.findById(ctxA, ID_PERCENT))._unsafeUnwrap();
    expect(current.version).toBe(1);
    expect(current.companyName).toBe('100% Corp');
  });

  it('increments version on update and hides the row after delete', async () => {
    const { pglite, repo } = await openRepository();
    const updateInput = parseUpdateClientInput({
      version: 1,
      companyName: '100% Updated',
      contactName: '更新担当',
      email: 'updated@example.com',
    })._unsafeUnwrap();

    const updated = (await repo.update(ctxA, ID_PERCENT, updateInput))._unsafeUnwrap();
    expect(updated.version).toBe(2);
    expect(updated.companyName).toBe('100% Updated');
    expect(updated.contactName).toBe('更新担当');
    expect(updated.email).toBe('updated@example.com');

    const persisted = (await repo.findById(ctxA, ID_PERCENT))._unsafeUnwrap();
    expect(persisted.version).toBe(2);
    expect(persisted.companyName).toBe('100% Updated');

    const deleted = (
      await repo.delete(ctxA, ID_PERCENT, parseRecordVersion(2)._unsafeUnwrap())
    )._unsafeUnwrap();
    expect(deleted.id).toBe(ID_PERCENT);

    const missing = await repo.findById(ctxA, ID_PERCENT);
    expect(missing.isErr()).toBe(true);
    expect(missing._unsafeUnwrapErr().kind).toBe('NotFound');

    const retained = await pglite.query('SELECT deleted_at FROM clients WHERE id = $1', [
      ID_PERCENT,
    ]);
    const retainedRow = validateZodSchema(DeletedAtRowSchema, retained.rows[0])._unsafeUnwrap();
    expect(retainedRow.deleted_at).not.toBeNull();
  });

  it('returns NotFound for cross-tenant find, update, and delete without changing the other tenant', async () => {
    const { repo } = await openRepository();
    const updateInput = parseUpdateClientInput({
      version: 1,
      companyName: '乗っ取り',
      contactName: '担当者',
      email: 'user@example.com',
    })._unsafeUnwrap();

    const found = await repo.findById(ctxA, ID_TENANT_B);
    expect(found.isErr()).toBe(true);
    expect(found._unsafeUnwrapErr().kind).toBe('NotFound');

    const updated = await repo.update(ctxA, ID_TENANT_B, updateInput);
    expect(updated.isErr()).toBe(true);
    expect(updated._unsafeUnwrapErr().kind).toBe('NotFound');

    const deleted = await repo.delete(ctxA, ID_TENANT_B, parseRecordVersion(1)._unsafeUnwrap());
    expect(deleted.isErr()).toBe(true);
    expect(deleted._unsafeUnwrapErr().kind).toBe('NotFound');

    const tenantB = (await repo.findById(ctxB, ID_TENANT_B))._unsafeUnwrap();
    expect(tenantB.companyName).toBe('100% Corp');
    expect(tenantB.version).toBe(1);
    expect(tenantB.tenantId).toBe(ctxB.tenantId);
  });

  it('creates a row with version 1 for the caller tenant', async () => {
    const { repo } = await openRepository();
    const input = parseCreateClientInput({
      companyName: '新規商事',
      contactName: '新規担当',
      email: 'new@example.com',
    })._unsafeUnwrap();

    const created = (await repo.create(ctxA, input))._unsafeUnwrap();
    expect(created.version).toBe(1);
    expect(created.tenantId).toBe(ctxA.tenantId);
    expect(created.companyName).toBe('新規商事');
    expect(created.contactName).toBe('新規担当');
    expect(created.email).toBe('new@example.com');

    const fetched = (await repo.findById(ctxA, created.id))._unsafeUnwrap();
    expect(fetched.tenantId).toBe(ctxA.tenantId);
    expect(fetched.version).toBe(1);
  });

  it('matches partial companyName substrings case-insensitively and counts only matching rows', async () => {
    const { repo } = await openRepository();
    const query = parseClientListQuery({ q: 'corp' })._unsafeUnwrap();
    expect(
      (await repo.list(ctxA, query))._unsafeUnwrap().map((client) => client.companyName),
    ).toEqual(['100% Corp', '100X Corp']);
    expect((await repo.count(ctxA, query))._unsafeUnwrap()).toBe(2);
  });

  it('returns Internal when a persisted row violates ClientEntitySchema', async () => {
    const { pglite, repo } = await openRepository();
    await pglite.query(
      'INSERT INTO clients (id, tenant_id, version, created_at, updated_at, deleted_at, company_name, contact_name, email) VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8)',
      [
        ID_CORRUPTED,
        't_001',
        '2026-03-01T00:00:00.000Z',
        '2026-04-08T00:00:00.000Z',
        null,
        'Broken Row',
        '担当者',
        'not-an-email',
      ],
    );

    const found = await repo.findById(ctxA, ID_CORRUPTED);
    expect(found.isErr()).toBe(true);
    expect(found._unsafeUnwrapErr().kind).toBe('Internal');

    const listed = await repo.list(ctxA, parseClientListQuery({})._unsafeUnwrap());
    expect(listed.isErr()).toBe(true);
    expect(listed._unsafeUnwrapErr().kind).toBe('Internal');
  });

  it('resolves pool outside transactions, commits/rolls back in readWriteTransaction, and rejects writes in readOnlyTransaction', async () => {
    const { database, rawDatabase, repo } = await openRepository();
    const createInput = parseCreateClientInput({
      companyName: 'TX確認商事',
      contactName: '担当',
      email: 'tx@example.com',
    })._unsafeUnwrap();

    expect(database(ctxA)).toBe(rawDatabase);

    const committed = (
      await database.readWriteTransaction(ctxA, (txCtx) => {
        expect(database(txCtx)).not.toBe(rawDatabase);
        return repo.create(txCtx, createInput);
      })
    )._unsafeUnwrap();
    expect((await repo.findById(ctxA, committed.id))._unsafeUnwrap().companyName).toBe(
      'TX確認商事',
    );

    const rolledBack = await database.readWriteTransaction(ctxA, (txCtx) =>
      repo
        .create(
          txCtx,
          parseCreateClientInput({
            companyName: 'ロールバック商事',
            contactName: '担当',
            email: 'tx@example.com',
          })._unsafeUnwrap(),
        )
        .andThen(() => errAsync(newInvalidArgumentError('rollback'))),
    );
    expect(rolledBack._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect(
      (
        await repo.count(ctxA, parseClientListQuery({ q: 'ロールバック商事' })._unsafeUnwrap())
      )._unsafeUnwrap(),
    ).toBe(0);

    const readOnlyWrite = await database.readOnlyTransaction(ctxA, (txCtx) =>
      repo.create(
        txCtx,
        parseCreateClientInput({
          companyName: 'RO禁止商事',
          contactName: '担当',
          email: 'tx@example.com',
        })._unsafeUnwrap(),
      ),
    );
    expect(readOnlyWrite._unsafeUnwrapErr().kind).toBe('Internal');
  });
});
