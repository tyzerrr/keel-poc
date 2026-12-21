import type { KeelMiddleware } from '@keel/runtime/http';
import type { QaRunIdValue, Role } from '@poc/shared';

export type CreateAppOptions = {
  readonly authMiddleware?: KeelMiddleware<Role>;
  readonly runId: QaRunIdValue | null;
};
