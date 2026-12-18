import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { toApiErrorResponse } from '@keel/runtime';
import { HealthResponseSchema } from '@poc/shared';
import { cors } from 'hono/cors';
import { resetDatabaseAndSeed } from './__qa/seed.js';
import { authMiddleware, type AppVariables } from './shared/auth.js';

export function createApp() {
  const app = new OpenAPIHono<{ Variables: AppVariables }>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const normalized = toApiErrorResponse(result.error);
        return c.json(normalized.body, normalized.status as 400);
      }
      return undefined;
    },
  });

  app.use(
    '*',
    cors({
      origin: (origin) => origin || 'http://127.0.0.1:5173',
      credentials: true,
    }),
  );

  app.onError((err, c) => {
    const normalized = toApiErrorResponse(err);
    return c.json(normalized.body, normalized.status as 400 | 403 | 404 | 409 | 500);
  });

  app.use('*', authMiddleware);

  const healthRoute = createRoute({
    method: 'get',
    path: '/health',
    responses: {
      200: {
        description: 'Service health check',
        content: {
          'application/json': {
            schema: HealthResponseSchema,
          },
        },
      },
    },
  });

  app.openapi(healthRoute, (c) => {
    return c.json({
      ok: true as const,
      service: 'poc-invoice-api',
      session: c.get('ctx'),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    app.post('/__qa/reset', async (c) => {
      const body = (await c.req.json().catch(() => ({}))) as { scenario?: string };
      const summary = await resetDatabaseAndSeed(body.scenario ?? 'default');
      return c.json(summary);
    });
  }

  app.doc('/doc', {
    openapi: '3.0.0',
    info: {
      version: '0.1.0',
      title: 'PoC Invoice API',
    },
  });

  return app;
}
