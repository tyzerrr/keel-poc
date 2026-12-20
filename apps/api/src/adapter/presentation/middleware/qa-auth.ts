import {
  newUnauthenticatedError,
  parseTenantId,
  parseUserId,
  type UnauthenticatedError,
  validate,
} from '@keel/runtime';
import { RoleSchema } from '@poc/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { err, ok, Result } from 'neverthrow';
import type { AppVariables } from './auth.type.js';

const failClosedAsUnauthenticated = (_error: unknown): null => null;

const decodeCookieComponent = Result.fromThrowable(
  (value: string): string => decodeURIComponent(value),
  () => newUnauthenticatedError('Cookie の形式が不正です'),
);

const readSingleCookie = (
  c: Context<{ Variables: AppVariables }>,
  cookieName: string,
): Result<string | null, UnauthenticatedError> => {
  const rawHeader = c.req.header('cookie');
  if (rawHeader === undefined || rawHeader.trim().length === 0) {
    return ok(null);
  }
  const matches = rawHeader
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${cookieName}=`));
  if (matches.length === 0) {
    return ok(null);
  }
  if (matches.length > 1) {
    return err(newUnauthenticatedError('重複した Cookie が検出されました'));
  }
  const rawValue = (matches[0] ?? '').slice(cookieName.length + 1);
  return decodeCookieComponent(rawValue).map((decoded) => {
    const trimmed = decoded.trim();
    return trimmed.length > 0 ? trimmed : null;
  });
};

const readSingleValue = (
  c: Context<{ Variables: AppVariables }>,
  names: { readonly headerName: string; readonly cookieName: string },
): Result<string | null, UnauthenticatedError> => {
  const headerValue = c.req.header(names.headerName)?.trim();
  const normalizedHeader = headerValue !== undefined && headerValue.length > 0 ? headerValue : null;
  return readSingleCookie(c, names.cookieName).andThen((normalizedCookie) => {
    if (
      normalizedHeader !== null &&
      normalizedCookie !== null &&
      normalizedHeader !== normalizedCookie
    ) {
      return err(newUnauthenticatedError('認証ヘッダと Cookie が矛盾しています'));
    }
    const value = normalizedHeader ?? normalizedCookie;
    if (value !== null && value.includes(',')) {
      return err(newUnauthenticatedError('認証ヘッダの形式が不正です'));
    }
    return ok(value);
  });
};

export const qaAuthMiddleware: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const tenantRaw = readSingleValue(c, {
    headerName: 'x-keel-tenant-id',
    cookieName: 'keel_qa_tenant',
  });
  const roleRaw = readSingleValue(c, {
    headerName: 'x-keel-role',
    cookieName: 'keel_qa_role',
  });
  const userRaw = readSingleValue(c, {
    headerName: 'x-keel-user-id',
    cookieName: 'keel_qa_user',
  });

  const resolved = Result.combine([tenantRaw, roleRaw, userRaw]).match(
    ([tenantValue, roleValue, userValue]) => {
      if (tenantValue === null || roleValue === null) {
        return null;
      }
      return parseTenantId(tenantValue)
        .andThen((tenantId) =>
          validate(RoleSchema, roleValue).andThen((role) =>
            parseUserId(userValue ?? `user-${role}-${tenantId}`).map((userId) => ({
              tenantId,
              userId,
              role,
            })),
          ),
        )
        .match((ctx) => ctx, failClosedAsUnauthenticated);
    },
    failClosedAsUnauthenticated,
  );

  c.set('ctx', resolved);
  await next();
};
