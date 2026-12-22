import {
  ApiErrorResponseSchema,
  defineSeedScenarios,
  newInternalError,
  parseAllowedKeelEnv,
  parseTotalCount,
  validateZodSchema,
} from '@keel/runtime';
import { QaRunIdValueSchema } from '@poc/shared';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { okAsync, ResultAsync } from 'neverthrow';
import { describe, expect, it, vi } from 'vitest';
import { createUnavailableAppContainer } from '../adapter/di/container.ts';
import { PaginatedClientDtosSchema } from '../adapter/presentation/routes/clients.type.ts';
import type { AppContainer } from '../usecase/interfaces/container.type.ts';
import { createQaApp } from './qa-app.ts';
import { createSeedRegistry } from './seed.ts';
import { PocSeedManifestSchema, type SeedDatabase, type SeedQueryResult } from './seed.type.ts';

const qaEnv = parseAllowedKeelEnv({ KEEL_ENV: 'qa' }, ['local', 'qa', 'fuzz'])._unsafeUnwrap();
const prodEnv = parseAllowedKeelEnv({ KEEL_ENV: 'production' }, [
  'staging',
  'production',
])._unsafeUnwrap();

const pgDialect = new PgDialect();
const DEFAULT_CLIENT_COUNT_ROW = {
  tenant_a_active: 21,
  tenant_a_soft_deleted: 1,
  tenant_b_active: 3,
  tenant_b_soft_deleted: 0,
};

const createStubDb = (options?: { readonly fail?: boolean }): SeedDatabase => ({
  execute:
    options?.fail === true
      ? vi
          .fn<(_query: SQL) => Promise<SeedQueryResult>>()
          .mockRejectedValue(new Error('SECRET_QA_DB_FAILURE'))
      : async (query: SQL): Promise<SeedQueryResult> => ({
          rows: pgDialect.sqlToQuery(query).sql.includes('FROM "public"."clients"')
            ? [DEFAULT_CLIENT_COUNT_ROW]
            : [],
        }),
});

describe('createQaApp (/__qa/reset and x-keel-qa-run-id)', () => {
  it('sets x-keel-qa-run-id header and resets to default scenario on empty body', async () => {
    const runId = validateZodSchema(QaRunIdValueSchema, 'qr_2026_test')._unsafeUnwrap();
    const app = createQaApp({
      keelEnv: qaEnv,
      runId,
      seedRegistry: createSeedRegistry(createStubDb()),
    })._unsafeUnwrap();

    const res = await app.request('/__qa/reset', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-keel-qa-run-id')).toBe('qr_2026_test');
    const manifest = validateZodSchema(PocSeedManifestSchema, await res.json())._unsafeUnwrap();
    expect(manifest.scenario).toBe('default');
    expect(manifest.counts['tenant-a'].clients).toEqual({ active: 21, softDeleted: 1 });
    expect(manifest.counts['tenant-b'].clients).toEqual({ active: 3, softDeleted: 0 });
  });

  it('rejects malformed JSON, unknown keys, and unknown scenarios with 400', async () => {
    const app = createQaApp({
      keelEnv: qaEnv,
      runId: null,
      seedRegistry: createSeedRegistry(createStubDb()),
    })._unsafeUnwrap();

    const malformed = await app.request('/__qa/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad',
    });
    expect(malformed.status).toBe(400);
    expect(
      validateZodSchema(ApiErrorResponseSchema, await malformed.json())._unsafeUnwrap().error.code,
    ).toBe('INVALID_ARGUMENT');

    const unknownKey = await app.request('/__qa/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenario: 'default', extra: 1 }),
    });
    expect(unknownKey.status).toBe(400);
    expect(
      validateZodSchema(ApiErrorResponseSchema, await unknownKey.json())._unsafeUnwrap().error.code,
    ).toBe('INVALID_ARGUMENT');

    const unknownScenario = await app.request('/__qa/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenario: 'nonexistent' }),
    });
    expect(unknownScenario.status).toBe(400);
    expect(
      validateZodSchema(ApiErrorResponseSchema, await unknownScenario.json())._unsafeUnwrap().error
        .code,
    ).toBe('INVALID_ARGUMENT');
  });

  it('returns 500 INTERNAL without leaking internal cause on seed failure', async () => {
    const app = createQaApp({
      keelEnv: qaEnv,
      runId: null,
      seedRegistry: createSeedRegistry(createStubDb({ fail: true })),
    })._unsafeUnwrap();

    const res = await app.request('/__qa/reset', { method: 'POST' });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain('SECRET_QA_DB_FAILURE');
    const parsed = validateZodSchema(ApiErrorResponseSchema, JSON.parse(text))._unsafeUnwrap();
    expect(parsed.error.code).toBe('INTERNAL');
  });

  it('refuses to mount /__qa/reset when keelEnv is production', () => {
    expect(
      createQaApp({
        keelEnv: prodEnv,
        runId: null,
        seedRegistry: createSeedRegistry(createStubDb()),
      })._unsafeUnwrapErr().kind,
    ).toBe('FailedPrecondition');
  });

  it('serializes concurrent POST /__qa/reset calls without interleaving seed execution', async () => {
    const events: string[] = [];
    const sequence = { count: 0 };
    const firstStarted = Promise.withResolvers<void>();
    const releaseFirst = Promise.withResolvers<void>();
    const baseRegistry = createSeedRegistry(createStubDb());
    const gatedRegistry = defineSeedScenarios({
      default: () => {
        sequence.count += 1;
        const callNumber = sequence.count;
        events.push(`start-${callNumber}`);
        const gate =
          callNumber === 1
            ? (() => {
                firstStarted.resolve();
                return ResultAsync.fromSafePromise(releaseFirst.promise);
              })()
            : okAsync(undefined);
        return gate
          .andThen(() => baseRegistry.run('default').mapErr(newInternalError))
          .map((manifest) => {
            events.push(`end-${callNumber}`);
            return manifest;
          });
      },
      empty: () => baseRegistry.run('empty').mapErr(newInternalError),
    });

    const app = createQaApp({
      keelEnv: qaEnv,
      runId: null,
      seedRegistry: gatedRegistry,
    })._unsafeUnwrap();

    const firstPromise = app.request('/__qa/reset', { method: 'POST' });
    await firstStarted.promise;
    const secondPromise = app.request('/__qa/reset', { method: 'POST' });
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    expect(events).toEqual(['start-1']);
    releaseFirst.resolve();

    const [first, second] = await Promise.all([firstPromise, secondPromise]);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(events).toEqual(['start-1', 'end-1', 'start-2', 'end-2']);
  });
});

describe('createQaApp QA auth via /api/me', () => {
  it('returns 200 for valid x-keel-tenant-id and x-keel-role headers', async () => {
    const app = createQaApp({
      keelEnv: qaEnv,
      runId: null,
      seedRegistry: createSeedRegistry(createStubDb()),
    })._unsafeUnwrap();

    const res = await app.request('/api/me', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'admin',
      },
    });
    expect(res.status).toBe(200);
  });

  it('returns 401 UNAUTHENTICATED when header and cookie auth values conflict', async () => {
    const app = createQaApp({
      keelEnv: qaEnv,
      runId: null,
      seedRegistry: createSeedRegistry(createStubDb()),
    })._unsafeUnwrap();

    const res = await app.request('/api/me', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'admin',
        cookie: 'keel_qa_tenant=tenant-b; keel_qa_role=admin',
      },
    });
    expect(res.status).toBe(401);
    expect(
      validateZodSchema(ApiErrorResponseSchema, await res.json())._unsafeUnwrap().error.code,
    ).toBe('UNAUTHENTICATED');
  });

  it('returns 401 UNAUTHENTICATED for an invalid role', async () => {
    const app = createQaApp({
      keelEnv: qaEnv,
      runId: null,
      seedRegistry: createSeedRegistry(createStubDb()),
    })._unsafeUnwrap();

    const res = await app.request('/api/me', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'superadmin',
      },
    });
    expect(res.status).toBe(401);
    expect(
      validateZodSchema(ApiErrorResponseSchema, await res.json())._unsafeUnwrap().error.code,
    ).toBe('UNAUTHENTICATED');
  });
});

describe('createQaApp container forwarding', () => {
  it('returns 503 UNAVAILABLE when container is omitted', async () => {
    const app = createQaApp({
      keelEnv: qaEnv,
      runId: null,
      seedRegistry: createSeedRegistry(createStubDb()),
    })._unsafeUnwrap();

    const res = await app.request('/api/clients', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'admin',
      },
    });
    expect(res.status).toBe(503);
    expect(
      validateZodSchema(ApiErrorResponseSchema, await res.json())._unsafeUnwrap().error.code,
    ).toBe('UNAVAILABLE');
  });

  it('forwards the injected container to createApp', async () => {
    const base = createUnavailableAppContainer();
    const container: AppContainer = {
      ...base,
      db: {
        readOnlyTransaction: (c, fn) => fn({ ...c }),
        readWriteTransaction: (c, fn) => fn({ ...c }),
      },
      clientRepository: {
        ...base.clientRepository,
        list: () => okAsync([]),
        count: () => okAsync(parseTotalCount(0)._unsafeUnwrap()),
      },
    };
    const app = createQaApp({
      keelEnv: qaEnv,
      runId: null,
      seedRegistry: createSeedRegistry(createStubDb()),
      container,
    })._unsafeUnwrap();

    const res = await app.request('/api/clients', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'admin',
      },
    });
    expect(res.status).toBe(200);
    expect(
      validateZodSchema(PaginatedClientDtosSchema, await res.json())._unsafeUnwrap().pagination,
    ).toEqual({
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
  });
});
