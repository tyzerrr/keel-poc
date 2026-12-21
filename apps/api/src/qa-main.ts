import { serve } from '@hono/node-server';
import {
  type InvalidArgumentError,
  type KeelEnv,
  newInvalidArgumentError,
  parseAllowedKeelEnv,
  validateZodSchema,
} from '@keel/runtime';
import { type QaRunIdValue, QaRunIdValueSchema } from '@poc/shared';
import { err, ok, type Result, ResultAsync } from 'neverthrow';
import { z } from 'zod';
import { createQaApp } from './__qa/qa-app.ts';
import { createSeedRegistry } from './__qa/seed.ts';
import { createAppContainer } from './adapter/di/container.ts';
import { createDatabaseClient, parseDatabaseUrl } from './adapter/infrastructure/db/client.ts';

const PortSchema = z.coerce.number().int().min(1).max(65_535).brand<'ServerPort'>();
const DEFAULT_PORT = 3001;
const QA_HOSTNAME = '127.0.0.1';
const DEFAULT_DATABASE_URL = 'postgresql://keel:keel@127.0.0.1:5439/poc_invoice';

const parseRunIdForEnv = (
  env: KeelEnv,
  rawRunId: string | undefined,
): Result<QaRunIdValue | null, InvalidArgumentError> => {
  if (rawRunId === undefined) {
    return env === 'qa'
      ? err(newInvalidArgumentError('KEEL_ENV=qa では KEEL_QA_RUN_ID の指定が必須です'))
      : ok(null);
  }
  return validateZodSchema(QaRunIdValueSchema, rawRunId);
};

const envResult = parseAllowedKeelEnv(process.env, ['local', 'qa', 'fuzz']);

const startupConfig = envResult.andThen((env) =>
  validateZodSchema(PortSchema, process.env['PORT'] ?? DEFAULT_PORT).andThen((port) =>
    parseDatabaseUrl(
      process.env['DATABASE_URL'] ?? (env === 'local' ? DEFAULT_DATABASE_URL : undefined),
    ).andThen((databaseUrl) =>
      parseRunIdForEnv(env, process.env['KEEL_QA_RUN_ID']).map((runId) => ({
        env,
        port,
        databaseUrl,
        runId,
      })),
    ),
  ),
);

startupConfig.match(
  ({ env, port, databaseUrl, runId }) => {
    const { pool, db } = createDatabaseClient(databaseUrl);
    const seedRegistry = createSeedRegistry(db);
    const container = createAppContainer(db);
    createQaApp({ keelEnv: env, runId, seedRegistry, container }).match(
      (app) => {
        const server = serve({ fetch: app.fetch, hostname: QA_HOSTNAME, port }, (info) => {
          console.log(
            `poc-invoice QA API (${env}) listening on http://${QA_HOSTNAME}:${info.port}`,
          );
        });

        const shutdown = (): void => {
          server.close(() => {
            void ResultAsync.fromPromise(pool.end(), (cause) => cause).match(
              () => {
                process.exit(0);
              },
              (cause) => {
                console.error('Failed to close DB pool cleanly:', cause);
                process.exit(1);
              },
            );
          });
        };

        process.once('SIGINT', shutdown);
        process.once('SIGTERM', shutdown);
      },
      (error) => {
        void ResultAsync.fromPromise(pool.end(), (cause) => cause).match(
          () => {
            console.error(error.message);
            process.exit(1);
          },
          (cause) => {
            console.error(error.message);
            console.error('Failed to close DB pool cleanly:', cause);
            process.exit(1);
          },
        );
      },
    );
  },
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
