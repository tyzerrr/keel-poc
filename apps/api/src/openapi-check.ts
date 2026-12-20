import { unauthenticatedMiddleware } from './adapter/presentation/middleware/auth.js';
import { createApp } from './app.js';

const app = createApp({
  authMiddleware: unauthenticatedMiddleware,
  runId: null,
});

const doc = app.getOpenAPIDocument({
  openapi: '3.0.0',
  info: {
    version: '0.1.0',
    title: 'PoC Invoice API',
  },
});

if (!doc.paths || Object.keys(doc.paths).length === 0) {
  console.error('OpenAPI document contains no paths');
  process.exit(1);
}

console.log(`OpenAPI OK (${Object.keys(doc.paths).length} paths)`);
