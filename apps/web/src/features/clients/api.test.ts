import { IDEMPOTENCY_KEY_HEADER, parseIdempotencyKey } from '@keel/runtime/idempotency';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  deleteClient,
  fetchClientById,
  fetchClients,
  fetchCurrentSessionMe,
  updateClient,
} from './api.ts';
import {
  ClientEmailSchema,
  ClientIdSchema,
  ClientListQuerySchema,
  ClientSchema,
  ClientSearchQuerySchema,
  ClientVersionSchema,
  CompanyNameSchema,
  ContactNameSchema,
  CreateClientInputSchema,
  DeleteClientResponseSchema,
  PaginatedClientsSchema,
  UpdateClientInputSchema,
} from './clients.type.ts';

const CLIENT_ID = '11111111-1111-4111-8111-111111111111';
const CREATE_KEY = parseIdempotencyKey('22222222-2222-4222-8222-222222222222')._unsafeUnwrap();
const UPDATE_KEY = parseIdempotencyKey('33333333-3333-4333-8333-333333333333')._unsafeUnwrap();
const DELETE_KEY = parseIdempotencyKey('44444444-4444-4444-8444-444444444444')._unsafeUnwrap();
const CREATED_AT = '2026-03-31T15:30:00.000Z';
const UPDATED_AT = '2026-04-01T00:00:00.000Z';

const validClient = {
  id: CLIENT_ID,
  companyName: '株式会社サンプル',
  contactName: '山田太郎',
  email: 'yamada@example.com',
  version: 1,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
};

const jsonResponse = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const parseClientId = () => {
  const parsed = ClientIdSchema.safeParse(CLIENT_ID);
  if (!parsed.success) {
    throw new Error('client id fixture is invalid');
  }
  return parsed.data;
};

const parseVersion = (value: number) => {
  const parsed = ClientVersionSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error('client version fixture is invalid');
  }
  return parsed.data;
};

const parseListQuery = (input: {
  readonly page: number;
  readonly limit: number;
  readonly q: string;
}) => {
  const parsed = ClientListQuerySchema.safeParse(input);
  if (!parsed.success) {
    throw new Error('client list query fixture is invalid');
  }
  return parsed.data;
};

const parseCreateInput = () => {
  const parsed = CreateClientInputSchema.safeParse({
    companyName: '株式会社サンプル',
    contactName: '山田太郎',
    email: 'yamada@example.com',
  });
  if (!parsed.success) {
    throw new Error('create input fixture is invalid');
  }
  return parsed.data;
};

const parseUpdateInput = () => {
  const parsed = UpdateClientInputSchema.safeParse({
    version: 2,
    companyName: '株式会社更新',
    contactName: '佐藤花子',
    email: 'sato@example.com',
  });
  if (!parsed.success) {
    throw new Error('update input fixture is invalid');
  }
  return parsed.data;
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('clients schemas', () => {
  it('accepts a valid Client and rejects unknown keys, untrimmed overflow, and invalid email', () => {
    expect(ClientSchema.safeParse(validClient).success).toBe(true);
    expect(ClientSchema.safeParse({ ...validClient, extra: true }).success).toBe(false);
    expect(
      ClientSchema.safeParse({
        ...validClient,
        companyName: ` ${'あ'.repeat(201)} `,
      }).success,
    ).toBe(false);
    expect(ClientSchema.safeParse({ ...validClient, email: 'not-an-email' }).success).toBe(false);
    expect(ClientSchema.safeParse({ ...validClient, version: 0 }).success).toBe(false);
  });

  it('trims companyName, contactName, email, and search query and rejects empty or whitespace-only required fields', () => {
    expect(CompanyNameSchema.safeParse('  株式会社A  ').success).toBe(true);
    expect(CompanyNameSchema.safeParse('  株式会社A  ').data).toBe('株式会社A');
    expect(CompanyNameSchema.safeParse('').success).toBe(false);
    expect(CompanyNameSchema.safeParse('   ').success).toBe(false);
    expect(CompanyNameSchema.safeParse('a'.repeat(200)).success).toBe(true);
    expect(CompanyNameSchema.safeParse('a'.repeat(201)).success).toBe(false);

    expect(ContactNameSchema.safeParse('  山田  ').data).toBe('山田');
    expect(ContactNameSchema.safeParse('').success).toBe(false);
    expect(ContactNameSchema.safeParse('   ').success).toBe(false);
    expect(ContactNameSchema.safeParse('a'.repeat(100)).success).toBe(true);
    expect(ContactNameSchema.safeParse('a'.repeat(101)).success).toBe(false);

    expect(ClientEmailSchema.safeParse('  user@example.com  ').data).toBe('user@example.com');
    expect(ClientEmailSchema.safeParse('').success).toBe(false);
    expect(ClientEmailSchema.safeParse('   ').success).toBe(false);
    expect(ClientEmailSchema.safeParse(`${'a'.repeat(242)}@example.com`).success).toBe(true);
    expect(ClientEmailSchema.safeParse(`${'a'.repeat(243)}@example.com`).success).toBe(false);
    expect(ClientEmailSchema.safeParse('invalid').success).toBe(false);

    expect(ClientSearchQuerySchema.safeParse('  検索  ').data).toBe('検索');
    expect(ClientSearchQuerySchema.safeParse('').success).toBe(true);
    expect(ClientSearchQuerySchema.safeParse('   ').data).toBe('');
    expect(ClientSearchQuerySchema.safeParse('a'.repeat(200)).success).toBe(true);
    expect(ClientSearchQuerySchema.safeParse('a'.repeat(201)).success).toBe(false);
  });

  it('rejects version below 1 and unknown keys on create, update, paginated, and delete payloads', () => {
    expect(ClientVersionSchema.safeParse(1).success).toBe(true);
    expect(ClientVersionSchema.safeParse(0).success).toBe(false);
    expect(ClientVersionSchema.safeParse(-1).success).toBe(false);
    expect(ClientVersionSchema.safeParse(1.5).success).toBe(false);

    expect(
      CreateClientInputSchema.safeParse({
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      }).success,
    ).toBe(true);
    expect(
      CreateClientInputSchema.safeParse({
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      CreateClientInputSchema.safeParse({
        companyName: '   ',
        contactName: '担当',
        email: 'a@example.com',
      }).success,
    ).toBe(false);

    expect(
      UpdateClientInputSchema.safeParse({
        version: 1,
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      }).success,
    ).toBe(true);
    expect(
      UpdateClientInputSchema.safeParse({
        version: 0,
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      }).success,
    ).toBe(false);
    expect(
      UpdateClientInputSchema.safeParse({
        version: 1,
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
        extra: true,
      }).success,
    ).toBe(false);

    expect(
      PaginatedClientsSchema.safeParse({
        items: [validClient],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      }).success,
    ).toBe(true);
    expect(
      PaginatedClientsSchema.safeParse({
        items: [validClient],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        extra: true,
      }).success,
    ).toBe(false);

    expect(DeleteClientResponseSchema.safeParse({ id: CLIENT_ID, deleted: true }).success).toBe(
      true,
    );
    expect(DeleteClientResponseSchema.safeParse({ id: CLIENT_ID, deleted: false }).success).toBe(
      false,
    );
    expect(
      DeleteClientResponseSchema.safeParse({ id: CLIENT_ID, deleted: true, extra: true }).success,
    ).toBe(false);
  });
});

describe('clients api', () => {
  it('builds list query strings, omits empty q, and parses paginated clients', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      jsonResponse(
        {
          items: [validClient],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
        200,
      ),
    );

    const listed = await fetchClients(parseListQuery({ page: 1, limit: 20, q: '  検索  ' }));
    expect(listed._unsafeUnwrap().items).toHaveLength(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/clients?page=1&limit=20&q=%E6%A4%9C%E7%B4%A2');

    const emptyQuery = await fetchClients(parseListQuery({ page: 2, limit: 20, q: '   ' }));
    expect(emptyQuery._unsafeUnwrap().items).toHaveLength(1);
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/clients?page=2&limit=20');
  });

  it('requests a client by id, current session, create, update, and delete with the contracted method and body', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = String(input);
      if (path === '/api/me') {
        return jsonResponse(
          { session: { tenantId: 't_001', userId: 'u_001', role: 'admin' } },
          200,
        );
      }
      if (
        path === `/api/clients/${CLIENT_ID}` &&
        (init?.method === undefined || init.method === 'GET')
      ) {
        return jsonResponse(validClient, 200);
      }
      if (path === '/api/clients' && init?.method === 'POST') {
        return jsonResponse(validClient, 201);
      }
      if (path === `/api/clients/${CLIENT_ID}` && init?.method === 'PATCH') {
        return jsonResponse({ ...validClient, version: 2, companyName: '株式会社更新' }, 200);
      }
      if (path === `/api/clients/${CLIENT_ID}?version=2` && init?.method === 'DELETE') {
        return jsonResponse({ id: CLIENT_ID, deleted: true }, 200);
      }
      return jsonResponse(
        {
          error: {
            code: 'NOT_FOUND',
            message: '見つかりません',
            fieldErrors: [],
            retryable: false,
          },
        },
        404,
      );
    });

    const me = await fetchCurrentSessionMe();
    expect(me._unsafeUnwrap().session.role).toBe('admin');
    expect(
      new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get(IDEMPOTENCY_KEY_HEADER),
    ).toBeNull();

    const detail = await fetchClientById(parseClientId());
    expect(detail._unsafeUnwrap().id).toBe(CLIENT_ID);
    expect(
      new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get(IDEMPOTENCY_KEY_HEADER),
    ).toBeNull();

    const created = await createClient(parseCreateInput(), CREATE_KEY);
    expect(created._unsafeUnwrap().companyName).toBe('株式会社サンプル');
    const createInit = fetchMock.mock.calls[2]?.[1];
    expect(createInit?.method).toBe('POST');
    expect(new Headers(createInit?.headers).get(IDEMPOTENCY_KEY_HEADER)).toBe(CREATE_KEY);
    expect(createInit?.body).toBe(
      JSON.stringify({
        companyName: '株式会社サンプル',
        contactName: '山田太郎',
        email: 'yamada@example.com',
      }),
    );

    const updated = await updateClient(parseClientId(), parseUpdateInput(), UPDATE_KEY);
    expect(updated._unsafeUnwrap().version).toBe(2);
    const updateInit = fetchMock.mock.calls[3]?.[1];
    expect(updateInit?.method).toBe('PATCH');
    expect(new Headers(updateInit?.headers).get(IDEMPOTENCY_KEY_HEADER)).toBe(UPDATE_KEY);
    expect(updateInit?.body).toBe(
      JSON.stringify({
        version: 2,
        companyName: '株式会社更新',
        contactName: '佐藤花子',
        email: 'sato@example.com',
      }),
    );

    const deleted = await deleteClient(parseClientId(), parseVersion(2), DELETE_KEY);
    expect(deleted._unsafeUnwrap()).toEqual({ id: CLIENT_ID, deleted: true });
    expect(fetchMock.mock.calls[4]?.[0]).toBe(`/api/clients/${CLIENT_ID}?version=2`);
    expect(new Headers(fetchMock.mock.calls[4]?.[1]?.headers).get(IDEMPOTENCY_KEY_HEADER)).toBe(
      DELETE_KEY,
    );
  });

  it('returns UnexpectedResponse when the list payload fails schema validation', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(
        {
          items: [{ ...validClient, extra: true }],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
        200,
      ),
    );
    const result = await fetchClients(parseListQuery({ page: 1, limit: 20, q: '' }));
    expect(result._unsafeUnwrapErr()).toEqual({ kind: 'UnexpectedResponse', status: 200 });
  });
});
