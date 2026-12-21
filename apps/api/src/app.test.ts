import { createRoute } from '@hono/zod-openapi';
import { ApiErrorResponseSchema, validateZodSchema } from '@keel/runtime';
import { newKeelContext, publicRoute } from '@keel/runtime/http';
import { QaRunIdValueSchema } from '@poc/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from './app.ts';

const OpenApiDocSchema = z
  .object({
    openapi: z.string(),
    paths: z.record(z.unknown()),
  })
  .readonly();

describe('@poc/api shell', () => {
  it('returns public health status and echoes runId without auth headers', async () => {
    const runId = validateZodSchema(QaRunIdValueSchema, 'qr_test_1234')._unsafeUnwrap();

    const app = createApp({ runId });
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      service: 'poc-invoice-api',
      runId: 'qr_test_1234',
    });
  });

  it('defaults to fail-closed unauthenticatedMiddleware and rejects /api/me with 401', async () => {
    const app = createApp({ runId: null });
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

  it('pre-initializes ctx to null even if a custom authMiddleware does not call c.set', async () => {
    const app = createApp({
      authMiddleware: async (_c, next) => {
        await next();
      },
      runId: null,
    });
    const res = await app.request('/api/me');
    expect(res.status).toBe(401);
  });

  it('returns structured 404 NOT_FOUND JSON for unknown paths', async () => {
    const app = createApp({ runId: null });
    const res = await app.request('/api/does-not-exist');
    expect(res.status).toBe(404);
    const parsed = validateZodSchema(ApiErrorResponseSchema, await res.json())._unsafeUnwrap();
    expect(parsed.error.code).toBe('NOT_FOUND');
  });

  it('converts Zod validation failures to 400 with fieldErrors and malformed JSON to 400 (not 500)', async () => {
    const app = createApp({ runId: null });
    const echoRoute = createRoute({
      method: 'post',
      path: '/api/echo',
      middleware: [publicRoute()],
      request: {
        body: {
          required: true,
          content: {
            'application/json': {
              schema: z.object({ amount: z.number().int().positive() }).strict(),
            },
          },
        },
      },
      responses: {
        200: {
          description: 'OK',
          content: {
            'application/json': {
              schema: z.object({ ok: z.literal(true) }).strict(),
            },
          },
        },
      },
    });
    app.openapi(echoRoute, (c) => {
      const keel = newKeelContext(c);
      return keel.json({ ok: true }, 200);
    });

    const invalidZod = await app.request('/api/echo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ amount: -5 }),
    });
    expect(invalidZod.status).toBe(400);
    const zodBody = validateZodSchema(
      ApiErrorResponseSchema,
      await invalidZod.json(),
    )._unsafeUnwrap();
    expect(zodBody.error.code).toBe('INVALID_ARGUMENT');
    expect(zodBody.error.fieldErrors.length).toBeGreaterThan(0);

    const malformedJson = await app.request('/api/echo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not-valid-json',
    });
    expect(malformedJson.status).toBe(400);
    const malformedBody = validateZodSchema(
      ApiErrorResponseSchema,
      await malformedJson.json(),
    )._unsafeUnwrap();
    expect(malformedBody.error.code).toBe('INVALID_ARGUMENT');
  });

  it('converts unexpected thrown errors to 500 INTERNAL without leaking cause or stack', async () => {
    const app = createApp({ runId: null });
    const boomRoute = createRoute({
      method: 'get',
      path: '/api/boom',
      middleware: [publicRoute()],
      responses: {
        200: {
          description: 'OK',
          content: {
            'application/json': {
              schema: z.object({ ok: z.literal(true) }).strict(),
            },
          },
        },
      },
    });
    app.openapi(boomRoute, () => {
      throw new Error('SECRET_DB_PASSWORD_LEAK');
    });

    const res = await app.request('/api/boom');
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain('SECRET_DB_PASSWORD_LEAK');
    const body = validateZodSchema(ApiErrorResponseSchema, JSON.parse(text))._unsafeUnwrap();
    expect(body.error.code).toBe('INTERNAL');
  });

  it('serves OpenAPI specification at /doc with /api/health and /api/me', async () => {
    const app = createApp({ runId: null });
    const res = await app.request('/doc');
    expect(res.status).toBe(200);
    const parsed = validateZodSchema(OpenApiDocSchema, await res.json())._unsafeUnwrap();
    expect(parsed.openapi).toBe('3.0.0');
    expect(parsed.paths['/api/health']).toBeDefined();
    expect(parsed.paths['/api/me']).toBeDefined();
  });
});
