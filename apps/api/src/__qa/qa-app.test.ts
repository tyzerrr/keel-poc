import { ApiErrorResponseSchema, validate } from '@keel/runtime';
import { QaRunIdValueSchema } from '@poc/shared';
import type { SQL } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { createQaApp } from './qa-app.js';
import { createSeedRegistry } from './seed.js';
import { PocSeedManifestSchema, type SeedDatabase, type SeedQueryResult } from './seed.type.js';

const createStubDb = (options?: { readonly fail?: boolean }): SeedDatabase => ({
  execute:
    options?.fail === true
      ? vi
          .fn<(_query: SQL) => Promise<SeedQueryResult>>()
          .mockRejectedValue(new Error('SECRET_QA_DB_FAILURE'))
      : async (_query: SQL): Promise<SeedQueryResult> => ({ rows: [] }),
});

describe('createQaApp (/__qa/reset and x-keel-qa-run-id)', () => {
  it('sets x-keel-qa-run-id header and resets to default scenario on empty body', async () => {
    const runId = validate(QaRunIdValueSchema, 'qr_2026_test')._unsafeUnwrap();
    const app = createQaApp({ runId, seedRegistry: createSeedRegistry(createStubDb()) });

    const res = await app.request('/__qa/reset', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-keel-qa-run-id')).toBe('qr_2026_test');
    const manifest = validate(PocSeedManifestSchema, await res.json())._unsafeUnwrap();
    expect(manifest.scenario).toBe('default');
  });

  it('rejects malformed JSON, unknown keys, and unknown scenarios with 400', async () => {
    const app = createQaApp({ runId: null, seedRegistry: createSeedRegistry(createStubDb()) });

    const malformed = await app.request('/__qa/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad',
    });
    expect(malformed.status).toBe(400);

    const unknownKey = await app.request('/__qa/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenario: 'default', extra: 1 }),
    });
    expect(unknownKey.status).toBe(400);

    const unknownScenario = await app.request('/__qa/reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ scenario: 'nonexistent' }),
    });
    expect(unknownScenario.status).toBe(400);
    const parsed = validate(ApiErrorResponseSchema, await unknownScenario.json())._unsafeUnwrap();
    expect(parsed.error.code).toBe('INVALID_ARGUMENT');
  });

  it('returns 500 INTERNAL without leaking internal cause on seed failure', async () => {
    const app = createQaApp({
      runId: null,
      seedRegistry: createSeedRegistry(createStubDb({ fail: true })),
    });

    const res = await app.request('/__qa/reset', { method: 'POST' });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain('SECRET_QA_DB_FAILURE');
    const parsed = validate(ApiErrorResponseSchema, JSON.parse(text))._unsafeUnwrap();
    expect(parsed.error.code).toBe('INTERNAL');
  });
});
