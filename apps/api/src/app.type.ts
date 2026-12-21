import type { KeelMiddleware } from '@keel/runtime/http';
import type { QaRunIdValue, Role } from '@poc/shared';
import type { AppContainer } from './usecase/interfaces/container.type.ts';

export type CreateAppOptions = {
  readonly authMiddleware?: KeelMiddleware<Role>;
  readonly runId: QaRunIdValue | null;
  readonly container?: AppContainer;
};
