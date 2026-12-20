import { type Role, type Session, SessionSchema, type TenantId } from '@poc/shared';
import { ok, Result } from 'neverthrow';
import { QA_TENANT_OPTIONS } from './qa-auth.type.js';

export { QA_TENANT_OPTIONS };

const SAFE_HEADER_VALUE_PATTERN = /^[\x21-\x7e]+$/;

const failClosedToNull = (_error: unknown): null => null;

const decodeCookieComponent = Result.fromThrowable(
  (value: string): string => decodeURIComponent(value),
  (): 'invalid' => 'invalid',
);

const isSafeAuthToken = (value: string): boolean =>
  value.length > 0 && !value.includes(',') && SAFE_HEADER_VALUE_PATTERN.test(value);

const readCookie = (name: string): string | null => {
  if (typeof document === 'undefined') {
    return null;
  }
  const matches = document.cookie
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${name}=`));
  if (matches.length !== 1) {
    return null;
  }
  const rawValue = (matches[0] ?? '').slice(name.length + 1);
  return decodeCookieComponent(rawValue).match((decoded) => {
    const trimmed = decoded.trim();
    return isSafeAuthToken(trimmed) ? trimmed : null;
  }, failClosedToNull);
};

const writeCookie = (name: string, value: string): void => {
  if (typeof document === 'undefined') {
    return;
  }
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; SameSite=Lax`;
};

const expireCookie = (name: string): void => {
  if (typeof document === 'undefined') {
    return;
  }
  document.cookie = `${name}=; path=/; Max-Age=0; SameSite=Lax`;
};

export const getCurrentSession = (): Session | null => {
  const tenantId = readCookie('keel_qa_tenant');
  const role = readCookie('keel_qa_role');
  if (tenantId === null || role === null) {
    return null;
  }
  const rawUserId = readCookie('keel_qa_user');
  const userId = rawUserId ?? `user-${role}-${tenantId}`;
  const parsed = SessionSchema.safeParse({ tenantId, role, userId });
  return parsed.success ? parsed.data : null;
};

export const setCurrentSession = (next: {
  readonly tenantId: TenantId;
  readonly role: Role;
}): Session | null => {
  const trimmedTenant = next.tenantId.trim();
  if (!isSafeAuthToken(trimmedTenant)) {
    return null;
  }
  const userId = `user-${next.role}-${trimmedTenant}`;
  const parsed = SessionSchema.safeParse({
    tenantId: trimmedTenant,
    role: next.role,
    userId,
  });
  if (!parsed.success) {
    return null;
  }
  writeCookie('keel_qa_tenant', parsed.data.tenantId);
  writeCookie('keel_qa_role', parsed.data.role);
  writeCookie('keel_qa_user', parsed.data.userId);
  return parsed.data;
};

export const clearCurrentSession = (): void => {
  expireCookie('keel_qa_tenant');
  expireCookie('keel_qa_role');
  expireCookie('keel_qa_user');
};

const setHeaderSafe = Result.fromThrowable(
  (headers: Headers, session: Session): void => {
    headers.set('x-keel-tenant-id', session.tenantId);
    headers.set('x-keel-role', session.role);
    headers.set('x-keel-user-id', session.userId);
  },
  (): 'invalid' => 'invalid',
);

export const attachQaSessionHeaders = (headers: Headers): Result<void, 'invalid'> => {
  const session = getCurrentSession();
  if (session === null) {
    return ok(undefined);
  }
  return setHeaderSafe(headers, session);
};
