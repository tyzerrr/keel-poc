import {
  type AuthContext,
  createUnavailableIdempotencyStore,
  type KeelDatabase,
  newAbortedError,
  newNotFoundError,
  newUnavailableError,
  parseRecordId,
  parseRecordVersion,
  parseTenantId,
  parseTotalCount,
  parseUserId,
  validateZodSchema,
} from '@keel/runtime';
import { RoleSchema } from '@poc/shared';
import { errAsync, okAsync } from 'neverthrow';
import { describe, expect, it, vi } from 'vitest';
import {
  parseClientEntity,
  parseClientListQuery,
  parseCreateClientInput,
  parseUpdateClientInput,
} from '../../domain/client/client.ts';
import type { ClientEntity } from '../../domain/client/client.type.ts';
import type { AppContainer } from '../interfaces/container.type.ts';
import type { ClientRepository } from '../interfaces/repositories/client-repository.type.ts';
import {
  createClient,
  deleteClient,
  getClientById,
  listClients,
  updateClient,
} from './client-interactor.ts';

const CLIENT_ID = parseRecordId('11111111-1111-4111-8111-111111111111')._unsafeUnwrap();
const VERSION_1 = parseRecordVersion(1)._unsafeUnwrap();
const VERSION_2 = parseRecordVersion(2)._unsafeUnwrap();
const CREATED_AT = new Date('2026-03-31T15:30:00.000Z');
const UPDATED_AT = new Date('2026-04-01T00:00:00.000Z');

const ctx = {
  tenantId: parseTenantId('t_001')._unsafeUnwrap(),
  userId: parseUserId('u_001')._unsafeUnwrap(),
  role: validateZodSchema(RoleSchema, 'admin')._unsafeUnwrap(),
};

const entity: ClientEntity = parseClientEntity({
  id: CLIENT_ID,
  tenantId: ctx.tenantId,
  companyName: '株式会社サンプル',
  contactName: '山田太郎',
  email: 'yamada@example.com',
  version: 1,
  createdAt: CREATED_AT,
  updatedAt: UPDATED_AT,
})._unsafeUnwrap();

const unused = () => errAsync(newUnavailableError());

const newMockRepository = (overrides: Partial<ClientRepository>): ClientRepository => ({
  list: unused,
  count: unused,
  findById: unused,
  create: unused,
  update: unused,
  delete: unused,
  ...overrides,
});

const passthroughDb: KeelDatabase = {
  readOnlyTransaction: (c, fn) => fn({ ...c }),
  readWriteTransaction: (c, fn) => fn({ ...c }),
};

const newContainer = (
  repository: ClientRepository,
  db: KeelDatabase = passthroughDb,
): AppContainer => ({
  db,
  clientRepository: repository,
  idempotencyStore: createUnavailableIdempotencyStore(),
});

describe('client interactors', () => {
  it('listClients runs list and count inside readOnlyTransaction using the derived txCtx', async () => {
    const query = parseClientListQuery({ page: 2, limit: 20, q: '' })._unsafeUnwrap();
    const total = parseTotalCount(21)._unsafeUnwrap();
    const listCtxs: AuthContext[] = [];
    const countCtxs: AuthContext[] = [];
    const list = vi.fn<ClientRepository['list']>((receivedCtx) => {
      listCtxs.push(receivedCtx);
      return okAsync([entity]);
    });
    const count = vi.fn<ClientRepository['count']>((receivedCtx) => {
      countCtxs.push(receivedCtx);
      return okAsync(total);
    });
    const readOnlyCalls: AuthContext[] = [];
    const readOnlyTransaction: KeelDatabase['readOnlyTransaction'] = (receivedCtx, fn) => {
      readOnlyCalls.push(receivedCtx);
      return fn({ ...receivedCtx });
    };
    const db: KeelDatabase = {
      readOnlyTransaction,
      readWriteTransaction: unused,
    };
    const container = newContainer(newMockRepository({ list, count }), db);

    const result = (await listClients(container, ctx, query))._unsafeUnwrap();
    expect(result.items).toEqual([entity]);
    expect(result.pagination).toEqual({ page: 2, limit: 20, total: 21, totalPages: 2 });
    expect(readOnlyCalls).toHaveLength(1);
    expect(readOnlyCalls[0]).toBe(ctx);
    expect(list).toHaveBeenCalledTimes(1);
    expect(count).toHaveBeenCalledTimes(1);
    expect(listCtxs[0]).not.toBe(ctx);
    expect(listCtxs[0]).toBe(countCtxs[0]);
    expect(listCtxs[0]).toEqual(ctx);
  });

  it('listClients propagates AbortedError from readOnlyTransaction', async () => {
    const query = parseClientListQuery({ page: 1, limit: 20, q: '' })._unsafeUnwrap();
    const container = newContainer(newMockRepository({}), {
      readOnlyTransaction: () => errAsync(newAbortedError()),
      readWriteTransaction: unused,
    });

    expect((await listClients(container, ctx, query))._unsafeUnwrapErr().kind).toBe('Aborted');
  });

  it('getClientById returns the entity and propagates NOT_FOUND', async () => {
    const found = newContainer(
      newMockRepository({
        findById: vi.fn<ClientRepository['findById']>().mockReturnValue(okAsync(entity)),
      }),
    );
    expect((await getClientById(found, ctx, CLIENT_ID))._unsafeUnwrap()).toEqual(entity);

    const missing = newContainer(
      newMockRepository({
        findById: vi
          .fn<ClientRepository['findById']>()
          .mockReturnValue(errAsync(newNotFoundError())),
      }),
    );
    expect((await getClientById(missing, ctx, CLIENT_ID))._unsafeUnwrapErr().kind).toBe('NotFound');
  });

  it('createClient returns the inserted entity', async () => {
    const input = parseCreateClientInput({
      companyName: '株式会社サンプル',
      contactName: '山田太郎',
      email: 'yamada@example.com',
    })._unsafeUnwrap();
    const container = newContainer(
      newMockRepository({
        create: vi.fn<ClientRepository['create']>().mockReturnValue(okAsync(entity)),
      }),
    );
    expect((await createClient(container, ctx, input))._unsafeUnwrap()).toEqual(entity);
  });

  it('updateClient returns the updated entity and propagates ABORTED', async () => {
    const input = parseUpdateClientInput({
      version: 1,
      companyName: '株式会社更新',
      contactName: '佐藤花子',
      email: 'sato@example.com',
    })._unsafeUnwrap();
    const updated = parseClientEntity({
      ...entity,
      companyName: '株式会社更新',
      contactName: '佐藤花子',
      email: 'sato@example.com',
      version: 2,
    })._unsafeUnwrap();
    const okContainer = newContainer(
      newMockRepository({
        update: vi.fn<ClientRepository['update']>().mockReturnValue(okAsync(updated)),
      }),
    );
    expect((await updateClient(okContainer, ctx, CLIENT_ID, input))._unsafeUnwrap()).toEqual(
      updated,
    );

    const conflict = newContainer(
      newMockRepository({
        update: vi.fn<ClientRepository['update']>().mockReturnValue(errAsync(newAbortedError())),
      }),
    );
    expect((await updateClient(conflict, ctx, CLIENT_ID, input))._unsafeUnwrapErr().kind).toBe(
      'Aborted',
    );
  });

  it('deleteClient returns deleted true and propagates ABORTED', async () => {
    const okContainer = newContainer(
      newMockRepository({
        delete: vi.fn<ClientRepository['delete']>().mockReturnValue(okAsync(entity)),
      }),
    );
    expect((await deleteClient(okContainer, ctx, CLIENT_ID, VERSION_1))._unsafeUnwrap()).toEqual({
      id: CLIENT_ID,
      deleted: true,
    });

    const conflict = newContainer(
      newMockRepository({
        delete: vi.fn<ClientRepository['delete']>().mockReturnValue(errAsync(newAbortedError())),
      }),
    );
    expect((await deleteClient(conflict, ctx, CLIENT_ID, VERSION_2))._unsafeUnwrapErr().kind).toBe(
      'Aborted',
    );
  });
});
