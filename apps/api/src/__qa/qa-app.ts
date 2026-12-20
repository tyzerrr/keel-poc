import { createRoute, type OpenAPIHono } from '@hono/zod-openapi';
import {
  ApiErrorResponseSchema,
  type InternalError,
  newInvalidArgumentError,
  type SeedScenarioRegistry,
  toHttpResponse,
  validate,
} from '@keel/runtime';
import type { QaRunIdValue } from '@poc/shared';
import { Result, ResultAsync } from 'neverthrow';
import type { AppVariables } from '../adapter/presentation/middleware/auth.type.js';
import { qaAuthMiddleware } from '../adapter/presentation/middleware/qa-auth.js';
import { createApp } from '../app.js';
import { type PocSeedManifest, PocSeedManifestSchema, QaResetRequestSchema } from './seed.type.js';

const RUN_ID_HEADER = 'x-keel-qa-run-id';

const parseJsonBody = Result.fromThrowable(
  (text: string): unknown => JSON.parse(text),
  () => newInvalidArgumentError('JSON 形式が不正です'),
);

const qaResetRoute = createRoute({
  method: 'post',
  path: '/__qa/reset',
  responses: {
    200: {
      description: 'Reset QA database and seed deterministic manifest',
      content: {
        'application/json': {
          schema: PocSeedManifestSchema,
        },
      },
    },
    400: {
      description: 'Invalid scenario or body',
      content: {
        'application/json': {
          schema: ApiErrorResponseSchema,
        },
      },
    },
    500: {
      description: 'Internal seed error',
      content: {
        'application/json': {
          schema: ApiErrorResponseSchema,
        },
      },
    },
  },
});

const assertNeverKind = (value: never): never => value;

export const createQaApp = (options: {
  readonly runId: QaRunIdValue | null;
  readonly seedRegistry: SeedScenarioRegistry<'default' | 'empty', PocSeedManifest, InternalError>;
}): OpenAPIHono<{ Variables: AppVariables }> =>
  createApp({
    authMiddleware: async (c, next) => {
      if (options.runId !== null) {
        c.header(RUN_ID_HEADER, options.runId);
      }
      await qaAuthMiddleware(c, next);
    },
    runId: options.runId,
    mountQaRoutes: (target) => {
      target.openapi(qaResetRoute, async (c) => {
        const rawText = await ResultAsync.fromPromise(c.req.text(), () =>
          newInvalidArgumentError('リクエスト本文を読み取れません'),
        );
        const resolvedBody = rawText.andThen((text) =>
          text.trim().length === 0
            ? validate(QaResetRequestSchema, {})
            : parseJsonBody(text).andThen((raw) => validate(QaResetRequestSchema, raw)),
        );
        return resolvedBody.match(
          async (body) => {
            const seeded = await options.seedRegistry.run(body.scenario);
            return seeded.match(
              (manifest) => c.json(manifest, 200),
              (error) => {
                const response = toHttpResponse(error);
                switch (error.kind) {
                  case 'InvalidArgument':
                    return c.json(response.body, 400);
                  case 'Internal':
                    return c.json(response.body, 500);
                  default:
                    return assertNeverKind(error);
                }
              },
            );
          },
          (error) => {
            const response = toHttpResponse(error);
            return c.json(response.body, 400);
          },
        );
      });
    },
  });
