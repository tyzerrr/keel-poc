import { extractOpenApiEndpoints, unauthenticatedMiddleware } from '@keel/runtime/http';
import { createApp } from './app.ts';

const app = createApp({
  authMiddleware: unauthenticatedMiddleware,
  runId: null,
});

extractOpenApiEndpoints(app, {
  openapi: '3.0.0',
  info: {
    version: '0.1.0',
    title: 'PoC Invoice API',
  },
}).match(
  (endpoints) => {
    if (endpoints.length === 0) {
      console.error('OpenAPI document contains no paths');
      process.exit(1);
    }
    console.log(JSON.stringify({ ok: true, count: endpoints.length, endpoints }));
  },
  (error) => {
    console.error(error.kind);
    process.exit(1);
  },
);
