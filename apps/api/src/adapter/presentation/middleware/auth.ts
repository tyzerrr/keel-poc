import { authorize, newUnauthenticatedError, toHttpResponse } from '@keel/runtime';
import type { Role } from '@poc/shared';
import type { MiddlewareHandler } from 'hono';
import type { AppVariables } from './auth.type.js';

export const publicRoute =
  (): MiddlewareHandler<{ Variables: AppVariables }> => async (_c, next) => {
    await next();
  };

export const unauthenticatedMiddleware: MiddlewareHandler<{ Variables: AppVariables }> = async (
  c,
  next,
) => {
  c.set('ctx', null);
  await next();
};

export const requireRole =
  (allowedRoles: readonly Role[]): MiddlewareHandler<{ Variables: AppVariables }> =>
  async (c, next) => {
    const ctx = c.get('ctx');
    if (ctx === null || ctx === undefined) {
      const response = toHttpResponse(newUnauthenticatedError('認証が必要です'));
      return c.json(response.body, response.status);
    }
    return authorize(allowedRoles)(ctx).match(
      async () => {
        await next();
        return undefined;
      },
      (error) => {
        const response = toHttpResponse(error);
        return c.json(response.body, response.status);
      },
    );
  };
