import {
  parseRecordId,
  parseRecordVersion,
  parseTenantId,
  parseUserId,
  validateZodSchema,
} from '@keel/runtime';
import { RoleSchema } from '@poc/shared';
import { describe, expect, it } from 'vitest';
import {
  parseClientListQuery,
  parseCreateClientInput,
  parseUpdateClientInput,
} from '../../domain/client/client.ts';
import { createDatabaseClient } from '../infrastructure/db/client.ts';
import { DatabaseUrlSchema } from '../infrastructure/db/client.type.ts';
import { createAppContainer, createUnavailableAppContainer } from './container.ts';

const ctx = {
  tenantId: parseTenantId('t_001')._unsafeUnwrap(),
  userId: parseUserId('u_001')._unsafeUnwrap(),
  role: validateZodSchema(RoleSchema, 'admin')._unsafeUnwrap(),
};

const CLIENT_ID = parseRecordId('11111111-1111-4111-8111-111111111111')._unsafeUnwrap();
const VERSION = parseRecordVersion(1)._unsafeUnwrap();

const unusedDatabaseUrl = validateZodSchema(
  DatabaseUrlSchema,
  'postgresql://keel:keel@127.0.0.1:5439/poc_invoice',
)._unsafeUnwrap();

describe('createUnavailableAppContainer', () => {
  it('returns Unavailable for every client repository method', async () => {
    const container = createUnavailableAppContainer();
    const query = parseClientListQuery({})._unsafeUnwrap();
    const createInput = parseCreateClientInput({
      companyName: '株式会社サンプル',
      contactName: '山田太郎',
      email: 'yamada@example.com',
    })._unsafeUnwrap();
    const updateInput = parseUpdateClientInput({
      version: 1,
      companyName: '株式会社サンプル',
      contactName: '山田太郎',
      email: 'yamada@example.com',
    })._unsafeUnwrap();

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
  });
});

describe('createAppContainer', () => {
  it('wires a client repository without querying the database', async () => {
    const { pool, db } = createDatabaseClient(unusedDatabaseUrl);
    const container = createAppContainer(db);
    expect(typeof container.clientRepository.list).toBe('function');
    expect(typeof container.clientRepository.count).toBe('function');
    expect(typeof container.clientRepository.findById).toBe('function');
    expect(typeof container.clientRepository.create).toBe('function');
    expect(typeof container.clientRepository.update).toBe('function');
    expect(typeof container.clientRepository.delete).toBe('function');
    await pool.end();
  });
});
