import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

describe('@poc/api shell', () => {
  it('returns health status with request session context', async () => {
    const app = createApp();
    const res = await app.request('/health', {
      headers: {
        'x-keel-tenant-id': 'tenant-b',
        'x-keel-role': 'accounting',
        'x-keel-user-id': 'user-acc-b',
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      service: 'poc-invoice-api',
      session: {
        tenantId: 'tenant-b',
        role: 'accounting',
        userId: 'user-acc-b',
      },
    });
  });

  it('serves OpenAPI specification at /doc', async () => {
    const app = createApp();
    const res = await app.request('/doc');
    expect(res.status).toBe(200);
    const json = (await res.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(json.openapi).toBe('3.0.0');
    expect(json.paths['/health']).toBeDefined();
  });
});
