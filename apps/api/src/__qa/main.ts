import {
  type InternalError,
  type InvalidArgumentError,
  newInternalError,
  parseAllowedKeelEnv,
} from '@keel/runtime';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import { createDatabaseClient, parseDatabaseUrl } from '../adapter/infrastructure/db/client.js';
import { createSeedRegistry } from './seed.js';

const DEFAULT_DATABASE_URL = 'postgresql://keel:keel@127.0.0.1:5439/poc_invoice';
const scenario = process.argv[2] ?? 'default';

const formatSeedError = (
  error: InvalidArgumentError | InternalError,
): Readonly<Record<string, unknown>> =>
  error.kind === 'Internal'
    ? {
        kind: error.kind,
        cause: error.cause instanceof Error ? error.cause.message : String(error.cause),
      }
    : {
        kind: error.kind,
        message: error.message,
      };

const executeSeed = (): Promise<void> =>
  parseAllowedKeelEnv(process.env, ['local', 'qa', 'fuzz'])
    .andThen((env) =>
      parseDatabaseUrl(
        process.env['DATABASE_URL'] ?? (env === 'local' ? DEFAULT_DATABASE_URL : undefined),
      ),
    )
    .asyncAndThen((databaseUrl) => {
      const { pool, db } = createDatabaseClient(databaseUrl);
      const registry = createSeedRegistry(db);
      const closePool = (): ResultAsync<void, InternalError> =>
        ResultAsync.fromPromise(pool.end(), newInternalError);
      return registry
        .run(scenario)
        .andThen((manifest) => closePool().map(() => manifest))
        .orElse((seedError) =>
          closePool()
            .orElse((closeError) => {
              console.error(JSON.stringify({ ok: false, closeError: formatSeedError(closeError) }));
              return okAsync(undefined);
            })
            .andThen(() => errAsync(seedError)),
        );
    })
    .match(
      (manifest) => {
        console.log(JSON.stringify({ ok: true, manifest }));
      },
      (error) => {
        console.error(JSON.stringify({ ok: false, error: formatSeedError(error) }));
        process.exit(1);
      },
    );

void executeSeed();
