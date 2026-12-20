import type { AuthContext } from '@keel/runtime';
import type { Role } from '@poc/shared';

export type AppVariables = {
  readonly ctx: AuthContext<Role> | null | undefined;
};
