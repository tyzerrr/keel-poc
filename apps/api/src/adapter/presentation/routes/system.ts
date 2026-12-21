import { createRoute } from '@hono/zod-openapi';
import { newInternalError, validateZodSchema } from '@keel/runtime';
import {
  type KeelApp,
  keelErrorResponses,
  newKeelContext,
  publicRoute,
  requireRole,
} from '@keel/runtime/http';
import {
  type HealthResponse,
  HealthResponseSchema,
  type MeResponse,
  MeResponseSchema,
  type QaRunIdValue,
  type Role,
  ServiceNameSchema,
} from '@poc/shared';

const SERVICE_NAME_RESULT = validateZodSchema(ServiceNameSchema, 'poc-invoice-api');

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
    500: keelErrorResponses[500],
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
    401: keelErrorResponses[401],
  },
});

export const registerSystemRoutes = (app: KeelApp<Role>, runId: QaRunIdValue | null): void => {
  app.openapi(healthRoute, (c) => {
    const keel = newKeelContext(c);
    return SERVICE_NAME_RESULT.match(
      (service) => {
        const body: HealthResponse = {
          ok: true,
          service,
          runId,
        };
        return keel.json(body, 200);
      },
      (error) => keel.internalError(newInternalError(error)),
    );
  });

  app.openapi(meRoute, (c) => {
    const keel = newKeelContext(c);
    return keel.requireAuth().match(
      (session) => {
        const body: MeResponse = { session };
        return keel.json(body, 200);
      },
      (error) => keel.unauthenticated(error),
    );
  });
};
