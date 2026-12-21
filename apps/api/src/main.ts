import { serve } from '@hono/node-server';
import { parseAllowedKeelEnv, validateZodSchema } from '@keel/runtime';
import { unauthenticatedMiddleware } from '@keel/runtime/http';
import { z } from 'zod';
import { createApp } from './app.ts';

const PortSchema = z.coerce.number().int().min(1).max(65_535).brand<'ServerPort'>();
const DEFAULT_PORT = 3001;

const startupConfig = parseAllowedKeelEnv(process.env, ['staging', 'production']).andThen((env) =>
  validateZodSchema(PortSchema, process.env['PORT'] ?? DEFAULT_PORT).map((port) => ({ env, port })),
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
