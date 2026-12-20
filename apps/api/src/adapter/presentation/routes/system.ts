import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import {
  ApiErrorResponseSchema,
  newInternalError,
  newUnauthenticatedError,
  toHttpResponse,
} from '@keel/runtime';
import {
  HealthResponseSchema,
  MeResponseSchema,
  type QaRunIdValue,
  ServiceNameSchema,
} from '@poc/shared';
import type { AppVariables } from '../middleware/auth.type.js';
import { publicRoute, requireRole } from '../middleware/auth.js';

const SERVICE_NAME_RESULT = ServiceNameSchema.safeParse('poc-invoice-api');

const healthRoute = createRoute({
  method: 'get',
  path: '/api/health',
  middleware: [publicRoute()],
  responses: {
    200: {
      description: 'Service health check',
      content: {
        'application/json': {
          schema: HealthResponseSchema,
        },
      },
    },
    500: {
      description: 'Internal error',
      content: {
        'application/json': {
          schema: ApiErrorResponseSchema,
        },
      },
    },
  },
});

const meRoute = createRoute({
  method: 'get',
  path: '/api/me',
  middleware: [requireRole(['admin', 'accounting', 'viewer'])],
  responses: {
    200: {
      description: 'Current authenticated session context',
      content: {
        'application/json': {
          schema: MeResponseSchema,
        },
      },
    },
    401: {
      description: 'Unauthenticated',
      content: {
        'application/json': {
          schema: ApiErrorResponseSchema,
        },
      },
    },
  },
});

export const registerSystemRoutes = (
  app: OpenAPIHono<{ Variables: AppVariables }>,
  runId: QaRunIdValue | null,
): void => {
  app.openapi(healthRoute, (c) => {
    if (!SERVICE_NAME_RESULT.success) {
      const response = toHttpResponse(newInternalError(SERVICE_NAME_RESULT.error));
      return c.json(response.body, 500);
    }
    return c.json(
      {
        ok: true,
        service: SERVICE_NAME_RESULT.data,
        runId,
      },
      200,
    );
  });

  app.openapi(meRoute, (c) => {
    const ctx = c.get('ctx');
    if (ctx === null || ctx === undefined) {
      const response = toHttpResponse(newUnauthenticatedError('認証が必要です'));
      return c.json(response.body, 401);
    }
    return c.json({ session: ctx }, 200);
  });
};
