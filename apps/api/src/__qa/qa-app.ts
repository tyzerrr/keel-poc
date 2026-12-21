import type {
  FailedPreconditionError,
  InternalError,
  KeelEnv,
  SeedScenarioRegistry,
} from '@keel/runtime';
import { createQaAuthMiddleware, type KeelApp, mountKeelQaResetRoute } from '@keel/runtime/http';
import { type QaRunIdValue, type Role, RoleSchema } from '@poc/shared';
import type { Result } from 'neverthrow';
import { createApp } from '../app.ts';
import type { AppContainer } from '../usecase/interfaces/container.type.ts';
import { type PocSeedManifest, PocSeedManifestSchema, QaResetRequestSchema } from './seed.type.ts';

export const createQaApp = (options: {
  readonly keelEnv: KeelEnv;
  readonly runId: QaRunIdValue | null;
  readonly seedRegistry: SeedScenarioRegistry<'default' | 'empty', PocSeedManifest, InternalError>;
  readonly container?: AppContainer;
}): Result<KeelApp<Role>, FailedPreconditionError> => {
  const app = createApp({
    authMiddleware: createQaAuthMiddleware({
      keelEnv: options.keelEnv,
      roleSchema: RoleSchema,
      runId: options.runId,
    }),
    runId: options.runId,
    ...(options.container === undefined ? {} : { container: options.container }),
  });
  return mountKeelQaResetRoute(app, {
    keelEnv: options.keelEnv,
    manifestSchema: PocSeedManifestSchema,
    seedRegistry: options.seedRegistry,
    requestSchema: QaResetRequestSchema,
  });
};
