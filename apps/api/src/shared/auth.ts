import { assertHasRole, type RequestContext } from '@keel/runtime';
import { RoleSchema, type Role } from '@poc/shared';
import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';

export interface AppVariables {
  ctx: RequestContext<Role>;
}

export const authMiddleware: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const tenantId = c.req.header('x-keel-tenant-id') ?? getCookie(c, 'keel_qa_tenant') ?? 'tenant-a';
  const rawRole = c.req.header('x-keel-role') ?? getCookie(c, 'keel_qa_role') ?? 'admin';
  const parsedRole = RoleSchema.safeParse(rawRole);
  const role: Role = parsedRole.success ? parsedRole.data : 'viewer';
  const userId =
    c.req.header('x-keel-user-id') ?? getCookie(c, 'keel_qa_user') ?? `user-${role}-${tenantId}`;

  c.set('ctx', { tenantId, userId, role });
  await next();
};

export function requireRole(
  allowedRoles: readonly Role[],
): MiddlewareHandler<{ Variables: AppVariables }> {
  return async (c, next) => {
    const ctx = c.get('ctx');
    assertHasRole(ctx, allowedRoles);
    await next();
  };
}
