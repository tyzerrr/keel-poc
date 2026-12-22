import {
  ApiErrorResponseSchema,
  createMemoryIdempotencyStore,
  IDEMPOTENCY_KEY_HEADER,
  IDEMPOTENCY_REPLAYED_HEADER,
  newAbortedError,
  newNotFoundError,
  parseRecordId,
  parseTenantId,
  parseTotalCount,
  parseUserId,
  validateZodSchema,
} from '@keel/runtime';
import type { KeelMiddleware } from '@keel/runtime/http';
import { type Role, RoleSchema } from '@poc/shared';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../../app.ts';
import { parseClientEntity } from '../../../domain/client/client.ts';
import type { ClientEntity, ClientListQuery } from '../../../domain/client/client.type.ts';
import type { AppContainer } from '../../../usecase/interfaces/container.type.ts';
import type { ClientRepository } from '../../../usecase/interfaces/repositories/client-repository.type.ts';
import {
  ClientDtoSchema,
  DeleteClientResponseSchema,
  PaginatedClientDtosSchema,
} from './clients.type.ts';

const CLIENT_A = parseRecordId('11111111-1111-4111-8111-111111111111')._unsafeUnwrap();
const CLIENT_B = parseRecordId('22222222-2222-4222-8222-222222222222')._unsafeUnwrap();
const CLIENT_PERCENT = parseRecordId('33333333-3333-4333-8333-333333333333')._unsafeUnwrap();
const MISSING_ID = parseRecordId('44444444-4444-4444-8444-444444444444')._unsafeUnwrap();
const TENANT_A = parseTenantId('t_001')._unsafeUnwrap();
const TENANT_B = parseTenantId('t_002')._unsafeUnwrap();
const CREATED_AT = new Date('2026-03-31T15:30:00.000Z');
const UPDATED_AT = new Date('2026-04-01T00:00:00.000Z');
const KEY_1 = '11111111-1111-4111-8111-111111111111';
const KEY_2 = '22222222-2222-4222-8222-222222222222';
const KEY_3 = '33333333-3333-4333-8333-333333333333';
const KEY_4 = '44444444-4444-4444-8444-444444444444';
const KEY_5 = '55555555-5555-4555-8555-555555555555';
const KEY_6 = '66666666-6666-4666-8666-666666666666';
const KEY_7 = '77777777-7777-4777-8777-777777777777';
const KEY_8 = '88888888-8888-4888-8888-888888888888';
const KEY_9 = '99999999-9999-4999-8999-999999999999';

const withKey = (headers: Readonly<Record<string, string>>, key: string) => ({
  ...headers,
  [IDEMPOTENCY_KEY_HEADER]: key,
});

const adminA = {
  'x-test-tenant': 't_001',
  'x-test-role': 'admin',
};
const accountingA = {
  'x-test-tenant': 't_001',
  'x-test-role': 'accounting',
};
const viewerA = {
  'x-test-tenant': 't_001',
  'x-test-role': 'viewer',
};
const adminB = {
  'x-test-tenant': 't_002',
  'x-test-role': 'admin',
};

const validCreateBody = {
  companyName: '株式会社新規',
  contactName: '新規担当',
  email: 'new@example.com',
};

const validUpdateBody = {
  version: 1,
  companyName: '株式会社更新',
  contactName: '更新担当',
  email: 'updated@example.com',
};

const testAuthMiddleware: KeelMiddleware<Role> = async (c, next) => {
  const tenantRaw = c.req.header('x-test-tenant');
  const roleRaw = c.req.header('x-test-role');
  if (tenantRaw !== undefined && roleRaw !== undefined) {
    parseTenantId(tenantRaw).match(
      (tenantId) => {
        validateZodSchema(RoleSchema, roleRaw).match(
          (role) => {
            parseUserId(`user-${roleRaw}-${tenantRaw}`).match(
              (userId) => {
                c.set('ctx', { tenantId, role, userId });
              },
              () => undefined,
            );
          },
          () => undefined,
        );
      },
      () => undefined,
    );
  }
  await next();
};

const newEntity = (input: {
  readonly id: typeof CLIENT_A;
  readonly tenantId: typeof TENANT_A;
  readonly companyName: string;
  readonly version: number;
}): ClientEntity =>
  parseClientEntity({
    id: input.id,
    tenantId: input.tenantId,
    companyName: input.companyName,
    contactName: '担当者',
    email: 'user@example.com',
    version: input.version,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
  })._unsafeUnwrap();

const newMemoryContainer = (seed: readonly ClientEntity[]): AppContainer => {
  const rows = seed.map((row) => ({ ...row, deleted: false }));

  const visible = (tenantId: typeof TENANT_A, query: ClientListQuery) =>
    rows
      .filter((row) => row.tenantId === tenantId && row.deleted === false)
      .filter((row) => (query.q.length === 0 ? true : row.companyName.includes(query.q)))
      .toSorted((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime());

  const repository: ClientRepository = {
    list: (ctx, query) => {
      const start = (query.page - 1) * query.limit;
      return okAsync(visible(ctx.tenantId, query).slice(start, start + query.limit));
    },
    count: (ctx, query) =>
      okAsync(parseTotalCount(visible(ctx.tenantId, query).length)._unsafeUnwrap()),
    findById: (ctx, id) => {
      const found = rows.find(
        (row) => row.id === id && row.tenantId === ctx.tenantId && row.deleted === false,
      );
      return found === undefined ? errAsync(newNotFoundError()) : okAsync(found);
    },
    create: (ctx, input) => {
      const created = newEntity({
        id: parseRecordId('55555555-5555-4555-8555-555555555555')._unsafeUnwrap(),
        tenantId: ctx.tenantId,
        companyName: input.companyName,
        version: 1,
      });
      rows.push({ ...created, contactName: input.contactName, email: input.email, deleted: false });
      return okAsync(rows[rows.length - 1] ?? created);
    },
    update: (ctx, id, input) => {
      const index = rows.findIndex(
        (row) => row.id === id && row.tenantId === ctx.tenantId && row.deleted === false,
      );
      const current = rows[index];
      if (current === undefined) {
        return errAsync(newNotFoundError());
      }
      if (current.version !== input.version) {
        return errAsync(newAbortedError());
      }
      const updated = parseClientEntity({
        id: current.id,
        tenantId: current.tenantId,
        companyName: input.companyName,
        contactName: input.contactName,
        email: input.email,
        version: current.version + 1,
        createdAt: current.createdAt,
        updatedAt: new Date('2026-04-02T00:00:00.000Z'),
      })._unsafeUnwrap();
      rows[index] = { ...updated, deleted: false };
      return okAsync(updated);
    },
    delete: (ctx, id, version) => {
      const index = rows.findIndex(
        (row) => row.id === id && row.tenantId === ctx.tenantId && row.deleted === false,
      );
      const current = rows[index];
      if (current === undefined) {
        return errAsync(newNotFoundError());
      }
      if (current.version !== version) {
        return errAsync(newAbortedError());
      }
      rows[index] = { ...current, deleted: true };
      return okAsync(current);
    },
  };

  const container: AppContainer = {
    db: {
      readOnlyTransaction: (c, fn) => fn({ ...c }),
      readWriteTransaction: (c, fn) => fn({ ...c }),
    },
    clientRepository: repository,
    idempotencyStore: createMemoryIdempotencyStore(),
  };
  return container;
};

const newTestApp = (container?: AppContainer) =>
  createApp({
    authMiddleware: testAuthMiddleware,
    runId: null,
    ...(container === undefined ? {} : { container }),
  });

const expectApiError = async (
  res: Response,
  status: number,
  code:
    | 'UNAUTHENTICATED'
    | 'PERMISSION_DENIED'
    | 'INVALID_ARGUMENT'
    | 'NOT_FOUND'
    | 'ABORTED'
    | 'UNAVAILABLE',
) => {
  expect(res.status).toBe(status);
  const body = validateZodSchema(ApiErrorResponseSchema, await res.json())._unsafeUnwrap();
  expect(body.error.code).toBe(code);
};

const readClientList = async (app: ReturnType<typeof newTestApp>) => {
  const res = await app.request('/api/clients', { headers: adminA });
  expect(res.status).toBe(200);
  return validateZodSchema(PaginatedClientDtosSchema, await res.json())._unsafeUnwrap();
};

const readClient = async (app: ReturnType<typeof newTestApp>, id: typeof CLIENT_A) => {
  const res = await app.request(`/api/clients/${id}`, { headers: adminA });
  expect(res.status).toBe(200);
  return validateZodSchema(ClientDtoSchema, await res.json())._unsafeUnwrap();
};

describe('clients routes', () => {
  const seed = [
    newEntity({
      id: CLIENT_A,
      tenantId: TENANT_A,
      companyName: '株式会社アルファ',
      version: 1,
    }),
    newEntity({
      id: CLIENT_PERCENT,
      tenantId: TENANT_A,
      companyName: '100%商事',
      version: 1,
    }),
    newEntity({
      id: CLIENT_B,
      tenantId: TENANT_B,
      companyName: '株式会社ベータ',
      version: 2,
    }),
  ];

  it('lists clients with default pagination and ISO timestamps', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const res = await app.request('/api/clients', { headers: adminA });
    expect(res.status).toBe(200);
    const body = validateZodSchema(PaginatedClientDtosSchema, await res.json())._unsafeUnwrap();
    expect(body.pagination).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    expect(body.items).toHaveLength(2);
    expect(body.items[0]?.createdAt).toBe('2026-03-31T15:30:00.000Z');
    expect(body.items[0]?.updatedAt).toBe('2026-04-01T00:00:00.000Z');
  });

  it('returns a client detail that matches ClientDtoSchema', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const dto = await readClient(app, CLIENT_A);
    expect(dto).toEqual({
      id: CLIENT_A,
      companyName: '株式会社アルファ',
      contactName: '担当者',
      email: 'user@example.com',
      version: 1,
      createdAt: '2026-03-31T15:30:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    });
  });

  it('enforces 401 then 403 then 400 for viewer with an invalid body or query', async () => {
    const app = newTestApp(newMemoryContainer(seed));

    const unauthenticated = await app.request('/api/clients', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    await expectApiError(unauthenticated, 401, 'UNAUTHENTICATED');

    const forbidden = await app.request('/api/clients', {
      method: 'POST',
      headers: { ...viewerA, 'content-type': 'application/json' },
      body: JSON.stringify({ companyName: '' }),
    });
    await expectApiError(forbidden, 403, 'PERMISSION_DENIED');

    const invalidQuery = await app.request('/api/clients?page=', { headers: viewerA });
    await expectApiError(invalidQuery, 400, 'INVALID_ARGUMENT');
  });

  it('rejects invalid list query values and non-uuid ids with 400', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    await expectApiError(
      await app.request('/api/clients?page=', { headers: adminA }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request('/api/clients?limit=101', { headers: adminA }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request('/api/clients?page=1.5', { headers: adminA }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request('/api/clients/not-a-uuid', { headers: adminA }),
      400,
      'INVALID_ARGUMENT',
    );
  });

  it('returns 404 for missing, deleted, and cross-tenant clients', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    await expectApiError(
      await app.request(`/api/clients/${MISSING_ID}`, { headers: adminA }),
      404,
      'NOT_FOUND',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_B}`, { headers: adminA }),
      404,
      'NOT_FOUND',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}`, { headers: adminB }),
      404,
      'NOT_FOUND',
    );
  });

  it('treats LIKE wildcards as literal search characters', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const res = await app.request('/api/clients?q=%25', { headers: adminA });
    expect(res.status).toBe(200);
    const body = validateZodSchema(PaginatedClientDtosSchema, await res.json())._unsafeUnwrap();
    expect(body.items.map((item) => item.companyName)).toEqual(['100%商事']);
  });

  it('creates, updates with version increment, and returns 409 on stale version', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const createdRes = await app.request('/api/clients', {
      method: 'POST',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_1),
      body: JSON.stringify(validCreateBody),
    });
    expect(createdRes.status).toBe(201);
    const created = validateZodSchema(ClientDtoSchema, await createdRes.json())._unsafeUnwrap();
    expect(created.version).toBe(1);

    const updatedRes = await app.request(`/api/clients/${CLIENT_A}`, {
      method: 'PATCH',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_2),
      body: JSON.stringify(validUpdateBody),
    });
    expect(updatedRes.status).toBe(200);
    const updated = validateZodSchema(ClientDtoSchema, await updatedRes.json())._unsafeUnwrap();
    expect(updated.version).toBe(2);

    const conflict = await app.request(`/api/clients/${CLIENT_A}`, {
      method: 'PATCH',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_3),
      body: JSON.stringify({
        version: 1,
        companyName: '株式会社再更新',
        contactName: '更新担当',
        email: 'updated@example.com',
      }),
    });
    await expectApiError(conflict, 409, 'ABORTED');
  });

  it('soft-deletes with 200 { id, deleted: true } and then returns 404', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const deletedRes = await app.request(`/api/clients/${CLIENT_A}?version=1`, {
      method: 'DELETE',
      headers: withKey(adminA, KEY_1),
    });
    expect(deletedRes.status).toBe(200);
    expect(
      validateZodSchema(DeleteClientResponseSchema, await deletedRes.json())._unsafeUnwrap(),
    ).toEqual({
      id: CLIENT_A,
      deleted: true,
    });
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}`, { headers: adminA }),
      404,
      'NOT_FOUND',
    );

    const stale = await app.request(`/api/clients/${CLIENT_PERCENT}?version=9`, {
      method: 'DELETE',
      headers: withKey(adminA, KEY_2),
    });
    await expectApiError(stale, 409, 'ABORTED');
  });

  it('returns 503 UNAVAILABLE when the default container is used', async () => {
    const app = newTestApp();
    const res = await app.request('/api/clients', { headers: adminA });
    await expectApiError(res, 503, 'UNAVAILABLE');
  });

  it('rejects POST and PATCH with text/plain or missing Content-Type without mutating data', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const before = await readClientList(app);
    const original = await readClient(app, CLIENT_A);

    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: withKey({ ...adminA, 'content-type': 'text/plain' }, KEY_1),
        body: JSON.stringify(validCreateBody),
      }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: withKey(adminA, KEY_2),
        body: JSON.stringify(validCreateBody),
      }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}`, {
        method: 'PATCH',
        headers: withKey({ ...adminA, 'content-type': 'text/plain' }, KEY_3),
        body: JSON.stringify(validUpdateBody),
      }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}`, {
        method: 'PATCH',
        headers: withKey(adminA, KEY_4),
        body: JSON.stringify(validUpdateBody),
      }),
      400,
      'INVALID_ARGUMENT',
    );

    const after = await readClientList(app);
    expect(after.pagination.total).toBe(before.pagination.total);
    expect(after.items).toHaveLength(before.items.length);
    expect(await readClient(app, CLIENT_A)).toEqual(original);
  });

  it('returns 403 for viewer PATCH and DELETE before validating body or query', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const original = await readClient(app, CLIENT_A);

    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}`, {
        method: 'PATCH',
        headers: { ...viewerA, 'content-type': 'application/json' },
        body: JSON.stringify({ companyName: '' }),
      }),
      403,
      'PERMISSION_DENIED',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}?version=abc`, {
        method: 'DELETE',
        headers: viewerA,
      }),
      403,
      'PERMISSION_DENIED',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}`, {
        method: 'DELETE',
        headers: viewerA,
      }),
      403,
      'PERMISSION_DENIED',
    );

    expect(await readClient(app, CLIENT_A)).toEqual(original);
  });

  it('returns 404 when PATCH or DELETE targets another tenant client', async () => {
    const app = newTestApp(newMemoryContainer(seed));

    await expectApiError(
      await app.request(`/api/clients/${CLIENT_B}`, {
        method: 'PATCH',
        headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_1),
        body: JSON.stringify(validUpdateBody),
      }),
      404,
      'NOT_FOUND',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_B}?version=2`, {
        method: 'DELETE',
        headers: withKey(adminA, KEY_2),
      }),
      404,
      'NOT_FOUND',
    );

    const tenantB = await app.request(`/api/clients/${CLIENT_B}`, { headers: adminB });
    expect(tenantB.status).toBe(200);
    const remaining = validateZodSchema(ClientDtoSchema, await tenantB.json())._unsafeUnwrap();
    expect(remaining.companyName).toBe('株式会社ベータ');
    expect(remaining.version).toBe(2);
  });

  it('rejects DELETE with missing, zero, or non-numeric version as 400', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const original = await readClient(app, CLIENT_A);

    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}`, {
        method: 'DELETE',
        headers: withKey(adminA, KEY_1),
      }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}?version=0`, {
        method: 'DELETE',
        headers: withKey(adminA, KEY_2),
      }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}?version=abc`, {
        method: 'DELETE',
        headers: withKey(adminA, KEY_3),
      }),
      400,
      'INVALID_ARGUMENT',
    );

    expect(await readClient(app, CLIENT_A)).toEqual(original);
  });

  it('allows accounting to create, update, and soft-delete clients', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const createdRes = await app.request('/api/clients', {
      method: 'POST',
      headers: withKey({ ...accountingA, 'content-type': 'application/json' }, KEY_1),
      body: JSON.stringify(validCreateBody),
    });
    expect(createdRes.status).toBe(201);
    const created = validateZodSchema(ClientDtoSchema, await createdRes.json())._unsafeUnwrap();
    expect(created.version).toBe(1);
    expect(created.companyName).toBe('株式会社新規');

    const updatedRes = await app.request(`/api/clients/${CLIENT_A}`, {
      method: 'PATCH',
      headers: withKey({ ...accountingA, 'content-type': 'application/json' }, KEY_2),
      body: JSON.stringify(validUpdateBody),
    });
    expect(updatedRes.status).toBe(200);
    const updated = validateZodSchema(ClientDtoSchema, await updatedRes.json())._unsafeUnwrap();
    expect(updated.version).toBe(2);
    expect(updated.companyName).toBe('株式会社更新');

    const deletedRes = await app.request(`/api/clients/${CLIENT_PERCENT}?version=1`, {
      method: 'DELETE',
      headers: withKey(accountingA, KEY_3),
    });
    expect(deletedRes.status).toBe(200);
    expect(
      validateZodSchema(DeleteClientResponseSchema, await deletedRes.json())._unsafeUnwrap(),
    ).toEqual({
      id: CLIENT_PERCENT,
      deleted: true,
    });
  });

  it('enforces Idempotency-Key after auth/role checks and rejects missing or malformed keys', async () => {
    const app = newTestApp(newMemoryContainer(seed));

    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(validCreateBody),
      }),
      401,
      'UNAUTHENTICATED',
    );
    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: { ...viewerA, 'content-type': 'application/json' },
        body: JSON.stringify(validCreateBody),
      }),
      403,
      'PERMISSION_DENIED',
    );
    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: { ...adminA, 'content-type': 'application/json' },
        body: JSON.stringify(validCreateBody),
      }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: withKey({ ...adminA, 'content-type': 'application/json' }, 'bad key!'),
        body: JSON.stringify(validCreateBody),
      }),
      400,
      'INVALID_ARGUMENT',
    );
    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: withKey({ ...adminA, 'content-type': 'application/json' }, 'a'.repeat(129)),
        body: JSON.stringify(validCreateBody),
      }),
      400,
      'INVALID_ARGUMENT',
    );
  });

  it('replays POST, PATCH, and DELETE responses with x-replayed header and executes mutations once', async () => {
    const app = newTestApp(newMemoryContainer(seed));
    const before = await readClientList(app);

    const firstCreate = await app.request('/api/clients', {
      method: 'POST',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_5),
      body: JSON.stringify(validCreateBody),
    });
    expect(firstCreate.status).toBe(201);
    const firstCreateBody = validateZodSchema(
      ClientDtoSchema,
      await firstCreate.json(),
    )._unsafeUnwrap();

    const replayCreate = await app.request('/api/clients', {
      method: 'POST',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_5),
      body: JSON.stringify(validCreateBody),
    });
    expect(replayCreate.status).toBe(201);
    expect(replayCreate.headers.get(IDEMPOTENCY_REPLAYED_HEADER)).toBe('true');
    expect(validateZodSchema(ClientDtoSchema, await replayCreate.json())._unsafeUnwrap()).toEqual(
      firstCreateBody,
    );
    expect((await readClientList(app)).pagination.total).toBe(before.pagination.total + 1);

    const firstPatch = await app.request(`/api/clients/${CLIENT_PERCENT}`, {
      method: 'PATCH',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_9),
      body: JSON.stringify(validUpdateBody),
    });
    expect(firstPatch.status).toBe(200);
    const firstPatchBody = validateZodSchema(
      ClientDtoSchema,
      await firstPatch.json(),
    )._unsafeUnwrap();
    expect(firstPatchBody.version).toBe(2);

    const replayPatch = await app.request(`/api/clients/${CLIENT_PERCENT}`, {
      method: 'PATCH',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_9),
      body: JSON.stringify(validUpdateBody),
    });
    expect(replayPatch.status).toBe(200);
    expect(replayPatch.headers.get(IDEMPOTENCY_REPLAYED_HEADER)).toBe('true');
    expect(validateZodSchema(ClientDtoSchema, await replayPatch.json())._unsafeUnwrap()).toEqual(
      firstPatchBody,
    );
    expect((await readClient(app, CLIENT_PERCENT)).version).toBe(2);

    const firstDelete = await app.request(`/api/clients/${CLIENT_A}?version=1`, {
      method: 'DELETE',
      headers: withKey(adminA, KEY_6),
    });
    expect(firstDelete.status).toBe(200);
    const firstDeleteBody = validateZodSchema(
      DeleteClientResponseSchema,
      await firstDelete.json(),
    )._unsafeUnwrap();

    const replayDelete = await app.request(`/api/clients/${CLIENT_A}?version=1`, {
      method: 'DELETE',
      headers: withKey(adminA, KEY_6),
    });
    expect(replayDelete.status).toBe(200);
    expect(replayDelete.headers.get(IDEMPOTENCY_REPLAYED_HEADER)).toBe('true');
    expect(
      validateZodSchema(DeleteClientResponseSchema, await replayDelete.json())._unsafeUnwrap(),
    ).toEqual(firstDeleteBody);
  });

  it('returns 409 ABORTED on concurrent in-flight duplicate keys and on optimistic-lock races', async () => {
    const base = newMemoryContainer(seed);
    const enteredCreate = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    const tracker = { createCalls: 0 };
    const gatedContainer: AppContainer = {
      ...base,
      clientRepository: {
        ...base.clientRepository,
        create: (ctx, input) => {
          tracker.createCalls += 1;
          enteredCreate.resolve();
          return ResultAsync.fromSafePromise(gate.promise).andThen(() =>
            base.clientRepository.create(ctx, input),
          );
        },
      },
    };
    const app = newTestApp(gatedContainer);

    const createOnePromise = app.request('/api/clients', {
      method: 'POST',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_7),
      body: JSON.stringify(validCreateBody),
    });
    await enteredCreate.promise;
    const createTwoResponse = await app.request('/api/clients', {
      method: 'POST',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_7),
      body: JSON.stringify(validCreateBody),
    });
    await expectApiError(createTwoResponse, 409, 'ABORTED');
    gate.resolve();

    const createOneResponse = await createOnePromise;
    expect(createOneResponse.status).toBe(201);
    expect(tracker.createCalls).toBe(1);

    const patchResponses = await Promise.all([
      app.request(`/api/clients/${CLIENT_A}`, {
        method: 'PATCH',
        headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_1),
        body: JSON.stringify(validUpdateBody),
      }),
      app.request(`/api/clients/${CLIENT_A}`, {
        method: 'PATCH',
        headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_2),
        body: JSON.stringify({ ...validUpdateBody, companyName: '株式会社別名' }),
      }),
    ]);
    expect(patchResponses.map((r) => r.status).toSorted()).toEqual([200, 409]);
    const versionConflict = patchResponses.find((r) => r.status === 409);
    expect(versionConflict).toBeDefined();
    if (versionConflict !== undefined) {
      await expectApiError(versionConflict, 409, 'ABORTED');
    }
  });

  it('rejects payload and query mismatches and releases keys on 4xx responses', async () => {
    const app = newTestApp(newMemoryContainer(seed));

    const created = await app.request('/api/clients', {
      method: 'POST',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_5),
      body: JSON.stringify(validCreateBody),
    });
    expect(created.status).toBe(201);

    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_5),
        body: JSON.stringify({ ...validCreateBody, companyName: '株式会社別会社' }),
      }),
      400,
      'INVALID_ARGUMENT',
    );

    const deleted = await app.request(`/api/clients/${CLIENT_A}?version=1`, {
      method: 'DELETE',
      headers: withKey(adminA, KEY_6),
    });
    expect(deleted.status).toBe(200);

    await expectApiError(
      await app.request(`/api/clients/${CLIENT_A}?version=2`, {
        method: 'DELETE',
        headers: withKey(adminA, KEY_6),
      }),
      400,
      'INVALID_ARGUMENT',
    );

    await expectApiError(
      await app.request('/api/clients', {
        method: 'POST',
        headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_8),
        body: JSON.stringify({ ...validCreateBody, companyName: '' }),
      }),
      400,
      'INVALID_ARGUMENT',
    );
    const retryAfterInvalid = await app.request('/api/clients', {
      method: 'POST',
      headers: withKey({ ...adminA, 'content-type': 'application/json' }, KEY_8),
      body: JSON.stringify(validCreateBody),
    });
    expect(retryAfterInvalid.status).toBe(201);
  });
});
