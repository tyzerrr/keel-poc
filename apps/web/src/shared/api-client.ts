import { type ApiError, newNetworkError, parseApiResponse } from '@keel/ui';
import { Result, ResultAsync } from 'neverthrow';
import type { z } from 'zod';
import { attachQaSessionHeaders } from './qa-auth.ts';

const buildRequestHeaders = Result.fromThrowable((init?: RequestInit): Headers => {
  const headers = new Headers(init?.headers);
  if (typeof init?.body === 'string' && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  return headers;
}, newNetworkError);

export const apiFetch = <TSchema extends z.ZodTypeAny>(
  path: string,
  schema: TSchema,
  init?: RequestInit,
): ResultAsync<z.infer<TSchema>, ApiError> =>
  buildRequestHeaders(init)
    .andThen((headers) =>
      attachQaSessionHeaders(headers)
        .map(() => headers)
        .mapErr(newNetworkError),
    )
    .asyncAndThen((headers) =>
      ResultAsync.fromPromise(
        fetch(path, {
          ...init,
          headers,
          credentials: 'include',
        }),
        newNetworkError,
      ).andThen((response) => parseApiResponse(response, schema)),
    );
