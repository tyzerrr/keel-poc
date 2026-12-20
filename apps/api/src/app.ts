import { OpenAPIHono } from '@hono/zod-openapi';
import {
  fromZodError,
  newInternalError,
  newInvalidArgumentError,
  newNotFoundError,
  toHttpResponse,
} from '@keel/runtime';
import { HTTPException } from 'hono/http-exception';
import type { AppVariables } from './adapter/presentation/middleware/auth.type.js';
import { unauthenticatedMiddleware } from './adapter/presentation/middleware/auth.js';
import { registerSystemRoutes } from './adapter/presentation/routes/system.js';
import type { CreateAppOptions } from './app.type.js';

export const createApp = (options: CreateAppOptions): OpenAPIHono<{ Variables: AppVariables }> => {
  const app = new OpenAPIHono<{ Variables: AppVariables }>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const response = toHttpResponse(fromZodError(result.error));
        return c.json(response.body, response.status);
      }
      return undefined;
    },
  });

  app.onError((error, c) => {
    if (error instanceof HTTPException && error.status === 400) {
      const response = toHttpResponse(newInvalidArgumentError('リクエスト形式が不正です'));
      return c.json(response.body, response.status);
    }
    const response = toHttpResponse(newInternalError(error));
    return c.json(response.body, response.status);
  });

  app.notFound((c) => {
    const response = toHttpResponse(newNotFoundError());
    return c.json(response.body, response.status);
  });

  app.use('*', async (c, next) => {
    c.set('ctx', null);
    await next();
  });

  app.use('*', options.authMiddleware ?? unauthenticatedMiddleware);

  registerSystemRoutes(app, options.runId);
  options.mountQaRoutes?.(app);

  app.doc('/doc', {
    openapi: '3.0.0',
    info: {
      version: '0.1.0',
      title: 'PoC Invoice API',
    },
  });

  return app;
};
