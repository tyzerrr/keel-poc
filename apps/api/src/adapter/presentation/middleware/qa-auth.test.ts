import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { registerSystemRoutes } from '../routes/system.js';
import type { AppVariables } from './auth.type.js';
import { requireRole, unauthenticatedMiddleware } from './auth.js';
import { qaAuthMiddleware } from './qa-auth.js';

const buildMiddlewareApp = (options?: { readonly mountAuth?: boolean }) => {
  const app = new OpenAPIHono<{ Variables: AppVariables }>();
  if (options?.mountAuth !== false) {
    app.use('*', qaAuthMiddleware);
  }
  registerSystemRoutes(app, null);
  const adminOnlyRoute = createRoute({
    method: 'get',
    path: '/api/admin-only',
    middleware: [requireRole(['admin'])],
    responses: {
      200: {
        description: 'Admin only',
        content: {
          'application/json': {
            schema: z.object({ ok: z.literal(true) }).strict(),
          },
        },
      },
    },
  });
  app.openapi(adminOnlyRoute, (c) => c.json({ ok: true }, 200));
  return app;
};

describe('auth & qaAuthMiddleware (fail-closed)', () => {
  it('returns 401 fail-closed even when upstream auth middleware did not initialize ctx', async () => {
    const app = buildMiddlewareApp({ mountAuth: false });
    const res = await app.request('/api/me');
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: {
        code: 'UNAUTHENTICATED',
        message: '認証が必要です',
        fieldErrors: [],
        retryable: false,
      },
    });
  });

  it('returns 403 PERMISSION_DENIED when role is not allowed by requireRole', async () => {
    const app = buildMiddlewareApp();
    const res = await app.request('/api/admin-only', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'viewer',
      },
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: {
        code: 'PERMISSION_DENIED',
        message: 'この操作を行う権限がありません',
        fieldErrors: [],
        retryable: false,
      },
    });
  });

  it('rejects unauthenticated requests to /api/me with 401', async () => {
    const app = buildMiddlewareApp();
    const res = await app.request('/api/me');
    expect(res.status).toBe(401);
  });

  it('rejects partial headers (tenant without role) with 401', async () => {
    const app = buildMiddlewareApp();
    const res = await app.request('/api/me', {
      headers: { 'x-keel-tenant-id': 'tenant-a' },
    });
    expect(res.status).toBe(401);
  });

  it('rejects unknown role headers with 401 instead of falling back', async () => {
    const app = buildMiddlewareApp();
    const res = await app.request('/api/me', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'superadmin',
      },
    });
    expect(res.status).toBe(401);
  });

  it('rejects conflicting header and cookie auth values with 401', async () => {
    const app = buildMiddlewareApp();
    const res = await app.request('/api/me', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'admin',
        cookie: 'keel_qa_tenant=tenant-b; keel_qa_role=admin',
      },
    });
    expect(res.status).toBe(401);
  });

  it('rejects comma-joined duplicate headers and duplicate same-name cookies with 401', async () => {
    const app = buildMiddlewareApp();
    const dupHeaderRes = await app.request('/api/me', {
      headers: {
        'x-keel-tenant-id': 'tenant-a, tenant-b',
        'x-keel-role': 'admin',
      },
    });
    expect(dupHeaderRes.status).toBe(401);

    const dupCookieRes = await app.request('/api/me', {
      headers: {
        cookie: 'keel_qa_tenant=tenant-a; keel_qa_tenant=tenant-b; keel_qa_role=admin',
      },
    });
    expect(dupCookieRes.status).toBe(401);
  });

  it('accepts cookie-only QA auth and derives default userId when x-keel-user-id is omitted', async () => {
    const app = buildMiddlewareApp();
    const res = await app.request('/api/me', {
      headers: {
        cookie: 'keel_qa_tenant=tenant-a; keel_qa_role=viewer',
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      session: {
        tenantId: 'tenant-a',
        role: 'viewer',
        userId: 'user-viewer-tenant-a',
      },
    });
  });

  it('accepts valid QA headers and resolves explicit userId', async () => {
    const app = buildMiddlewareApp();
    const res = await app.request('/api/me', {
      headers: {
        'x-keel-tenant-id': 'tenant-b',
        'x-keel-role': 'accounting',
        'x-keel-user-id': 'user-acc-b',
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      session: {
        tenantId: 'tenant-b',
        role: 'accounting',
        userId: 'user-acc-b',
      },
    });
  });

  it('ignores QA headers when prod unauthenticatedMiddleware is mounted', async () => {
    const app = new OpenAPIHono<{ Variables: AppVariables }>();
    app.use('*', unauthenticatedMiddleware);
    registerSystemRoutes(app, null);
    const res = await app.request('/api/me', {
      headers: {
        'x-keel-tenant-id': 'tenant-a',
        'x-keel-role': 'admin',
      },
    });
    expect(res.status).toBe(401);
  });
});
