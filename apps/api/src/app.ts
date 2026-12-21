import { createKeelApp, type KeelApp } from '@keel/runtime/http';
import type { Role } from '@poc/shared';
import { createUnavailableAppContainer } from './adapter/di/container.ts';
import { registerClientRoutes } from './adapter/presentation/routes/clients.ts';
import { registerSystemRoutes } from './adapter/presentation/routes/system.ts';
import type { CreateAppOptions } from './app.type.ts';

export const createApp = (options: CreateAppOptions): KeelApp<Role> => {
  const app = createKeelApp<Role>(
    options.authMiddleware === undefined ? undefined : { authMiddleware: options.authMiddleware },
  );
  const container = options.container ?? createUnavailableAppContainer();

  registerSystemRoutes(app, options.runId);
  registerClientRoutes(app, container);

  app.doc('/doc', {
    openapi: '3.0.0',
    info: {
      version: '0.1.0',
      title: 'PoC Invoice API',
    },
  });

  return app;
};
