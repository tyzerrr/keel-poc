import type { OpenAPIHono } from '@hono/zod-openapi';
import type { QaRunIdValue } from '@poc/shared';
import type { MiddlewareHandler } from 'hono';
import type { AppVariables } from './adapter/presentation/middleware/auth.type.js';

export type CreateAppOptions = {
  readonly authMiddleware?: MiddlewareHandler<{ Variables: AppVariables }>;
  readonly runId: QaRunIdValue | null;
  readonly mountQaRoutes?: (app: OpenAPIHono<{ Variables: AppVariables }>) => void;
};
