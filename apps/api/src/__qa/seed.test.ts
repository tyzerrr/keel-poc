import { validateSeedManifest } from '@keel/runtime';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import { parseDatabaseUrl } from '../adapter/infrastructure/db/client.ts';
import { createSeedRegistry, measureClientCounts } from './seed.ts';
import { PocSeedManifestSchema, type SeedDatabase, type SeedQueryResult } from './seed.type.ts';

const pgDialect = new PgDialect();
const stringifySql = (query: SQL): string => pgDialect.sqlToQuery(query).sql;

const DEFAULT_CLIENT_COUNT_ROW = {
  tenant_a_active: 21,
  tenant_a_soft_deleted: 1,
  tenant_b_active: 3,
  tenant_b_soft_deleted: 0,
};

const createMockSeedDb = (input: {
  readonly tables: readonly string[];
  readonly failOnTruncate?: boolean;
  readonly clientCountRows?: readonly unknown[];
}): {
  readonly db: SeedDatabase;
  readonly executed: string[];
} => {
  const executed: string[] = [];
  const failingTruncate = vi
    .fn<() => Promise<SeedQueryResult>>()
    .mockRejectedValue(new Error('truncate failed'));
  const db: SeedDatabase = {
    execute: (query: SQL): Promise<SeedQueryResult> => {
      const text = stringifySql(query);
      executed.push(text);
      if (text.includes('pg_tables')) {
        return Promise.resolve({ rows: input.tables.map((tablename) => ({ tablename })) });
      }
      if (text.includes('FROM "public"."clients"')) {
        return Promise.resolve({
          rows: input.clientCountRows ?? [DEFAULT_CLIENT_COUNT_ROW],
        });
      }
      if (input.failOnTruncate === true) {
        return failingTruncate();
      }
      return Promise.resolve({ rows: [] });
    },
  };
  return { db, executed };
};

describe('parseDatabaseUrl', () => {
  it('postgres:// と postgresql:// の URL を受理する', () => {
    expect(
      parseDatabaseUrl('postgresql://keel:keel@127.0.0.1:5439/poc_invoice')._unsafeUnwrap(),
    ).toBe('postgresql://keel:keel@127.0.0.1:5439/poc_invoice');
    expect(parseDatabaseUrl('postgres://user:pass@localhost:5432/db')._unsafeUnwrap()).toBe(
      'postgres://user:pass@localhost:5432/db',
    );
  });

  it('空文字・非 URL・非 PostgreSQL スキームを拒否する', () => {
    expect(parseDatabaseUrl('')._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect(parseDatabaseUrl('   ')._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect(parseDatabaseUrl('not-a-url')._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect(parseDatabaseUrl('http://127.0.0.1:5439/db')._unsafeUnwrapErr().kind).toBe(
      'InvalidArgument',
    );
  });
});

describe('createSeedRegistry', () => {
  it('default シナリオで __drizzle* を除外した public テーブルを TRUNCATE し厳格なマニフェストを返す', async () => {
    const { db, executed } = createMockSeedDb({
      tables: ['__drizzle_migrations', 'invoices', 'clients'],
    });
    const registry = createSeedRegistry(db);

    const manifest = (await registry.run('default'))._unsafeUnwrap();

    expect(PocSeedManifestSchema.safeParse(manifest).success).toBe(true);
    expect(validateSeedManifest(manifest)._unsafeUnwrap()).toEqual(manifest);
    expect(registry.names).toEqual(['default', 'empty']);
    expect(executed[1]).toBe(
      'TRUNCATE TABLE "public"."invoices", "public"."clients" RESTART IDENTITY CASCADE',
    );
    expect(executed.some((sqlText) => sqlText.includes('INSERT INTO "public"."clients"'))).toBe(
      true,
    );
    expect(executed.some((sqlText) => sqlText.includes('FROM "public"."clients"'))).toBe(true);
    expect(manifest.scenario).toBe('default');
    expect(manifest.tenants['tenant-a'].canary).toBe('cnrya9k2m4');
    expect(manifest.tenants['tenant-b'].canary).toBe('cnryb7f4k2');
    expect(manifest.entities['tenant-a'].samples['primary']?.state).toBe('active');
    expect(manifest.entities['tenant-a'].samples['archived']?.state).toBe('softDeleted');
    expect(manifest.counts['tenant-a'].samples).toEqual({ active: 21, softDeleted: 1 });
    expect(manifest.counts['tenant-b'].samples).toEqual({ active: 3, softDeleted: 0 });
    expect(manifest.counts['tenant-a'].clients).toEqual({ active: 21, softDeleted: 1 });
    expect(manifest.counts['tenant-b'].clients).toEqual({ active: 3, softDeleted: 0 });
    expect(manifest.entities['tenant-a'].clients['primary']?.version).toBe(3);
    expect(manifest.entities['tenant-a'].clients['archived']?.state).toBe('softDeleted');
    expect(manifest.entities['tenant-b'].clients['primary']?.label).toContain('cnryb7f4k2');
    expect(manifest.entities['tenant-b'].samples['primary']?.version).toBe(2);
    expect(manifest.entities['tenant-b'].samples['primary']?.label).toContain('cnryb7f4k2');
  });

  it('対象テーブルが 0 件のときは TRUNCATE を実行せずに完了する', async () => {
    const { db, executed } = createMockSeedDb({ tables: ['__drizzle_migrations'] });
    const registry = createSeedRegistry(db);

    const manifest = (await registry.run('empty'))._unsafeUnwrap();

    expect(executed).toHaveLength(1);
    expect(validateSeedManifest(manifest)._unsafeUnwrap()).toEqual(manifest);
    expect(manifest.counts['tenant-a'].samples).toEqual({ active: 0, softDeleted: 0 });
    expect(manifest.counts['tenant-a'].clients).toEqual({ active: 0, softDeleted: 0 });
    expect(manifest.counts['tenant-b'].clients).toEqual({ active: 0, softDeleted: 0 });
  });

  it('単一行の集計結果をそのまま返し、すべて 0 でもフォールバックしない', async () => {
    const populated = createMockSeedDb({ tables: ['clients'] });
    expect((await measureClientCounts(populated.db))._unsafeUnwrap()).toEqual({
      'tenant-a': { active: 21, softDeleted: 1 },
      'tenant-b': { active: 3, softDeleted: 0 },
    });

    const empty = createMockSeedDb({
      tables: ['clients'],
      clientCountRows: [
        {
          tenant_a_active: 0,
          tenant_a_soft_deleted: 0,
          tenant_b_active: 0,
          tenant_b_soft_deleted: 0,
        },
      ],
    });
    expect((await measureClientCounts(empty.db))._unsafeUnwrap()).toEqual({
      'tenant-a': { active: 0, softDeleted: 0 },
      'tenant-b': { active: 0, softDeleted: 0 },
    });
  });

  it('集計結果が 0 行または複数行のときは InternalError を返す', async () => {
    const zeroRows = createMockSeedDb({
      tables: ['clients'],
      clientCountRows: [],
    });
    expect((await measureClientCounts(zeroRows.db))._unsafeUnwrapErr().kind).toBe('Internal');
    expect((await createSeedRegistry(zeroRows.db).run('default'))._unsafeUnwrapErr().kind).toBe(
      'Internal',
    );

    const multiRows = createMockSeedDb({
      tables: ['clients'],
      clientCountRows: [DEFAULT_CLIENT_COUNT_ROW, DEFAULT_CLIENT_COUNT_ROW],
    });
    expect((await measureClientCounts(multiRows.db))._unsafeUnwrapErr().kind).toBe('Internal');
  });

  it('集計行の形が不正なときは InternalError を返す', async () => {
    const { db } = createMockSeedDb({
      tables: ['clients'],
      clientCountRows: [{ tenant_id: 'tenant-a', active: 21, soft_deleted: 1 }],
    });

    const error = (await measureClientCounts(db))._unsafeUnwrapErr();
    expect(error.kind).toBe('Internal');
  });

  it('TRUNCATE が失敗したときは InternalError を返す', async () => {
    const { db } = createMockSeedDb({ tables: ['invoices'], failOnTruncate: true });
    const registry = createSeedRegistry(db);

    const error = (await registry.run('default'))._unsafeUnwrapErr();
    expect(error.kind).toBe('Internal');
  });

  it('未知のシナリオ名は InvalidArgument を返す', async () => {
    const { db } = createMockSeedDb({ tables: [] });
    const registry = createSeedRegistry(db);

    const error = (await registry.run('unknown-scenario'))._unsafeUnwrapErr();
    expect(error.kind).toBe('InvalidArgument');
  });
});
