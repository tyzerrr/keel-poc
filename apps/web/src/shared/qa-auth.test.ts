import { TenantIdSchema } from '@poc/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { attachQaSessionHeaders, getCurrentSession, setCurrentSession } from './qa-auth.js';

const setFakeDocumentCookie = (initialCookie: string): { readonly written: string[] } => {
  const written: string[] = [];
  let current = initialCookie;
  Object.defineProperty(globalThis, 'document', {
    value: {
      get cookie(): string {
        return current;
      },
      set cookie(next: string) {
        written.push(next);
        current = next;
      },
    },
    writable: true,
    configurable: true,
  });
  return { written };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'document');
});

describe('web qa-auth (fail-closed)', () => {
  it('returns null when cookies are missing or document is undefined', () => {
    expect(getCurrentSession()).toBeNull();
    setFakeDocumentCookie('');
    expect(getCurrentSession()).toBeNull();
  });

  it('fails closed without throwing on malformed percent-encoding, non-ASCII, CRLF, duplicate, comma, or whitespace cookies', () => {
    setFakeDocumentCookie('keel_qa_tenant=%E0%A4%A; keel_qa_role=admin');
    expect(getCurrentSession()).toBeNull();

    setFakeDocumentCookie('keel_qa_tenant=%E3%83%86; keel_qa_role=admin');
    expect(getCurrentSession()).toBeNull();

    setFakeDocumentCookie('keel_qa_tenant=a%0Ab; keel_qa_role=admin');
    expect(getCurrentSession()).toBeNull();

    setFakeDocumentCookie('keel_qa_tenant=tenant-a; keel_qa_tenant=tenant-b; keel_qa_role=admin');
    expect(getCurrentSession()).toBeNull();

    setFakeDocumentCookie('keel_qa_tenant=tenant-a,tenant-b; keel_qa_role=admin');
    expect(getCurrentSession()).toBeNull();

    setFakeDocumentCookie('keel_qa_tenant=%20%20; keel_qa_role=admin');
    expect(getCurrentSession()).toBeNull();

    setFakeDocumentCookie('keel_qa_tenant=tenant-a; keel_qa_role=admin; keel_qa_user=');
    expect(getCurrentSession()).toEqual({
      tenantId: 'tenant-a',
      role: 'admin',
      userId: 'user-admin-tenant-a',
    });
  });

  it('parses valid cookies and attaches QA headers safely', () => {
    setFakeDocumentCookie('keel_qa_tenant=tenant-b; keel_qa_role=accounting; keel_qa_user=u-1');
    expect(getCurrentSession()).toEqual({
      tenantId: 'tenant-b',
      role: 'accounting',
      userId: 'u-1',
    });

    const headers = new Headers();
    expect(attachQaSessionHeaders(headers)._unsafeUnwrap()).toBeUndefined();
    expect(headers.get('x-keel-tenant-id')).toBe('tenant-b');
    expect(headers.get('x-keel-role')).toBe('accounting');
    expect(headers.get('x-keel-user-id')).toBe('u-1');
  });

  it('writes cookies for valid inputs and does not overwrite cookies on unsafe tokens', () => {
    const tracker = setFakeDocumentCookie('');
    const validTenant = TenantIdSchema.safeParse('tenant-a');
    expect(validTenant.success).toBe(true);
    if (validTenant.success) {
      expect(setCurrentSession({ tenantId: validTenant.data, role: 'viewer' })).toEqual({
        tenantId: 'tenant-a',
        role: 'viewer',
        userId: 'user-viewer-tenant-a',
      });
    }
    expect(tracker.written).toEqual([
      'keel_qa_tenant=tenant-a; path=/; SameSite=Lax',
      'keel_qa_role=viewer; path=/; SameSite=Lax',
      'keel_qa_user=user-viewer-tenant-a; path=/; SameSite=Lax',
    ]);

    const unsafeTracker = setFakeDocumentCookie('keel_qa_tenant=tenant-a');
    const unsafeTenant = TenantIdSchema.safeParse('tenant-a,bad');
    expect(unsafeTenant.success).toBe(true);
    if (unsafeTenant.success) {
      expect(setCurrentSession({ tenantId: unsafeTenant.data, role: 'admin' })).toBeNull();
    }
    expect(unsafeTracker.written).toEqual([]);
  });
});
