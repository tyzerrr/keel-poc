import { parseApiError } from '@keel/ui';
import { RoleSchema, type Role, type Session } from '@poc/shared';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

function writeCookie(name: string, value: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; SameSite=Lax`;
}

export function getCurrentSession(): Session {
  const tenantId = readCookie('keel_qa_tenant') ?? 'tenant-a';
  const parsedRole = RoleSchema.safeParse(readCookie('keel_qa_role') ?? 'admin');
  const role: Role = parsedRole.success ? parsedRole.data : 'admin';
  const userId = readCookie('keel_qa_user') ?? `user-${role}-${tenantId}`;
  return { tenantId, role, userId };
}

export function setCurrentSession(next: { tenantId: string; role: Role }): Session {
  const userId = `user-${next.role}-${next.tenantId}`;
  writeCookie('keel_qa_tenant', next.tenantId);
  writeCookie('keel_qa_role', next.role);
  writeCookie('keel_qa_user', userId);
  return { tenantId: next.tenantId, role: next.role, userId };
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const session = getCurrentSession();
  const headers = new Headers(init?.headers);
  headers.set('x-keel-tenant-id', session.tenantId);
  headers.set('x-keel-role', session.role);
  headers.set('x-keel-user-id', session.userId);
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    throw await parseApiError(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}
