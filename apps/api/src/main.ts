import { serve } from '@hono/node-server';
import { parseAllowedKeelEnv, validate } from '@keel/runtime';
import { z } from 'zod';
import { unauthenticatedMiddleware } from './adapter/presentation/middleware/auth.js';
import { createApp } from './app.js';

const PortSchema = z.coerce.number().int().min(1).max(65_535).brand<'ServerPort'>();
const DEFAULT_PORT = 3001;

const startupConfig = parseAllowedKeelEnv(process.env, ['staging', 'production']).andThen((env) =>
  validate(PortSchema, process.env['PORT'] ?? DEFAULT_PORT).map((port) => ({ env, port })),
);

startupConfig.match(
  ({ env, port }) => {
    const app = createApp({
      authMiddleware: unauthenticatedMiddleware,
      runId: null,
    });

    const server = serve({ fetch: app.fetch, port }, (info) => {
      console.log(`poc-invoice API (${env}) listening on :${info.port}`);
    });

    const shutdown = (): void => {
      server.close(() => {
        process.exit(0);
      });
    };

    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  },
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
