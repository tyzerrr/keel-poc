import { describe, expect, it } from 'vitest';
import {
  parseClientEmail,
  parseClientEntity,
  parseClientListQuery,
  parseClientSearchQuery,
  parseCompanyName,
  parseContactName,
  parseCreateClientInput,
  parseUpdateClientInput,
} from './client.ts';
import {
  ClientEmailSchema,
  ClientEntitySchema,
  ClientListQuerySchema,
  ClientSearchQuerySchema,
  CompanyNameSchema,
  ContactNameSchema,
  CreateClientInputSchema,
  UpdateClientInputSchema,
} from './client.type.ts';

const CLIENT_ID = '11111111-1111-4111-8111-111111111111';
const CREATED_AT = new Date('2026-03-31T15:30:00.000Z');
const UPDATED_AT = new Date('2026-04-01T00:00:00.000Z');
const UNSAFE_INTEGER = Number.MAX_SAFE_INTEGER + 1;

describe('client domain schemas', () => {
  it('trims companyName and accepts 1..200 characters', () => {
    expect(parseCompanyName('  株式会社A  ')._unsafeUnwrap()).toBe('株式会社A');
    expect(CompanyNameSchema.safeParse('').success).toBe(false);
    expect(CompanyNameSchema.safeParse('   ').success).toBe(false);
    expect(CompanyNameSchema.safeParse('a'.repeat(200)).success).toBe(true);
    expect(CompanyNameSchema.safeParse('a'.repeat(201)).success).toBe(false);
    expect(parseCompanyName('')._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect(parseCompanyName('a'.repeat(201))._unsafeUnwrapErr().kind).toBe('InvalidArgument');
  });

  it('trims contactName and accepts 1..100 characters', () => {
    expect(parseContactName('  山田  ')._unsafeUnwrap()).toBe('山田');
    expect(ContactNameSchema.safeParse('').success).toBe(false);
    expect(ContactNameSchema.safeParse('   ').success).toBe(false);
    expect(ContactNameSchema.safeParse('a'.repeat(100)).success).toBe(true);
    expect(ContactNameSchema.safeParse('a'.repeat(101)).success).toBe(false);
    expect(parseContactName('')._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect(parseContactName('a'.repeat(101))._unsafeUnwrapErr().kind).toBe('InvalidArgument');
  });

  it('trims email, requires a valid address, and accepts 1..254 characters', () => {
    expect(parseClientEmail('  user@example.com  ')._unsafeUnwrap()).toBe('user@example.com');
    expect(ClientEmailSchema.safeParse('').success).toBe(false);
    expect(ClientEmailSchema.safeParse('   ').success).toBe(false);
    expect(ClientEmailSchema.safeParse(`${'a'.repeat(242)}@example.com`).success).toBe(true);
    expect(ClientEmailSchema.safeParse(`${'a'.repeat(243)}@example.com`).success).toBe(false);
    expect(ClientEmailSchema.safeParse('invalid').success).toBe(false);
    expect(parseClientEmail('invalid')._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect(parseClientEmail('')._unsafeUnwrapErr().kind).toBe('InvalidArgument');
  });

  it('trims search query, allows empty, and rejects 201 characters', () => {
    expect(parseClientSearchQuery('  検索  ')._unsafeUnwrap()).toBe('検索');
    expect(ClientSearchQuerySchema.safeParse('').success).toBe(true);
    expect(parseClientSearchQuery('   ')._unsafeUnwrap()).toBe('');
    expect(ClientSearchQuerySchema.safeParse('a'.repeat(200)).success).toBe(true);
    expect(ClientSearchQuerySchema.safeParse('a'.repeat(201)).success).toBe(false);
    expect(parseClientSearchQuery('a'.repeat(201))._unsafeUnwrapErr().kind).toBe('InvalidArgument');
  });

  it('accepts create/update payloads and rejects unknown keys, empty fields, and version < 1', () => {
    expect(
      parseCreateClientInput({
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      })._unsafeUnwrap(),
    ).toEqual({
      companyName: '株式会社A',
      contactName: '担当',
      email: 'a@example.com',
    });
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
      parseUpdateClientInput({
        version: 1,
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      })._unsafeUnwrap(),
    ).toEqual({
      version: 1,
      companyName: '株式会社A',
      contactName: '担当',
      email: 'a@example.com',
    });
    expect(
      UpdateClientInputSchema.safeParse({
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      }).success,
    ).toBe(false);
    expect(
      UpdateClientInputSchema.safeParse({
        version: 0,
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      }).success,
    ).toBe(false);
  });

  it('parses list query defaults and rejects empty, float, NaN, non-positive, and oversized values', () => {
    expect(parseClientListQuery({})._unsafeUnwrap()).toEqual({ page: 1, limit: 20, q: '' });
    expect(parseClientListQuery({ page: '2', limit: '10', q: '  検索  ' })._unsafeUnwrap()).toEqual(
      {
        page: 2,
        limit: 10,
        q: '検索',
      },
    );
    expect(ClientListQuerySchema.safeParse({ page: '' }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ page: '1.5' }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ page: 'NaN' }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ page: -1 }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ extra: true }).success).toBe(false);
  });

  it('rejects non-integer and unsafe version, page, and limit values', () => {
    expect(
      UpdateClientInputSchema.safeParse({
        version: 1.5,
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      }).success,
    ).toBe(false);
    expect(
      UpdateClientInputSchema.safeParse({
        version: UNSAFE_INTEGER,
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      }).success,
    ).toBe(false);
    expect(
      parseUpdateClientInput({
        version: 1.5,
        companyName: '株式会社A',
        contactName: '担当',
        email: 'a@example.com',
      })._unsafeUnwrapErr().kind,
    ).toBe('InvalidArgument');
    expect(ClientListQuerySchema.safeParse({ page: 1.5 }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ page: UNSAFE_INTEGER }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ limit: 1.5 }).success).toBe(false);
    expect(ClientListQuerySchema.safeParse({ limit: UNSAFE_INTEGER }).success).toBe(false);
    expect(parseClientListQuery({ page: 1.5 })._unsafeUnwrapErr().kind).toBe('InvalidArgument');
    expect(parseClientListQuery({ limit: UNSAFE_INTEGER })._unsafeUnwrapErr().kind).toBe(
      'InvalidArgument',
    );
  });

  it('parses a ClientEntity and rejects invalid branded fields', () => {
    const entity = parseClientEntity({
      id: CLIENT_ID,
      tenantId: 't_001',
      companyName: '株式会社サンプル',
      contactName: '山田太郎',
      email: 'yamada@example.com',
      version: 1,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
    })._unsafeUnwrap();
    expect(entity.id).toBe(CLIENT_ID);
    expect(
      ClientEntitySchema.safeParse({
        id: CLIENT_ID,
        tenantId: 't_001',
        companyName: '株式会社サンプル',
        contactName: '山田太郎',
        email: 'yamada@example.com',
        version: 1,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      ClientEntitySchema.safeParse({
        id: CLIENT_ID,
        tenantId: 't_002',
        companyName: '株式会社サンプル',
        contactName: '山田太郎',
        email: 'yamada@example.com',
        version: 1.5,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
      }).success,
    ).toBe(false);
  });
});
