import { createKeelApp, type KeelApp } from '@keel/runtime/http';
import type { Role } from '@poc/shared';
import { registerSystemRoutes } from './adapter/presentation/routes/system.ts';
import type { CreateAppOptions } from './app.type.ts';

export const createApp = (options: CreateAppOptions): KeelApp<Role> => {
  const app = createKeelApp<Role>(
    options.authMiddleware === undefined ? undefined : { authMiddleware: options.authMiddleware },
  );
  registerSystemRoutes(app, options.runId);
  app.doc('/doc', {
    openapi: '3.0.0',
    info: {
      version: '0.1.0',
      title: 'PoC Invoice API',
    },
  });
  return app;
};
