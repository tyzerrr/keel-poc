import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiFetch } from './api-client.ts';

const DemoSchema = z.object({ ok: z.literal(true), value: z.number() }).strict();

afterEach(() => {
  vi.restoreAllMocks();
});

describe('apiFetch', () => {
  it('sets content-type: application/json only for string body without caller override and sends credentials: include', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ ok: true, value: 42 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );

    const getRes = await apiFetch('/api/demo', DemoSchema);
    expect(getRes._unsafeUnwrap()).toEqual({ ok: true, value: 42 });
    const getInit = fetchMock.mock.calls[0]?.[1];
    expect(getInit?.credentials).toBe('include');
    expect(new Headers(getInit?.headers).has('content-type')).toBe(false);

    const formData = new FormData();
    formData.append('k', 'v');
    const formRes = await apiFetch('/api/demo', DemoSchema, { method: 'POST', body: formData });
    expect(formRes._unsafeUnwrap()).toEqual({ ok: true, value: 42 });
    const formInit = fetchMock.mock.calls[1]?.[1];
    expect(new Headers(formInit?.headers).has('content-type')).toBe(false);

    const jsonRes = await apiFetch('/api/demo', DemoSchema, {
      method: 'POST',
      body: JSON.stringify({ a: 1 }),
    });
    expect(jsonRes._unsafeUnwrap()).toEqual({ ok: true, value: 42 });
    const jsonInit = fetchMock.mock.calls[2]?.[1];
    expect(new Headers(jsonInit?.headers).get('content-type')).toBe('application/json');

    const customRes = await apiFetch('/api/demo', DemoSchema, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'raw',
    });
    expect(customRes._unsafeUnwrap()).toEqual({ ok: true, value: 42 });
    const customInit = fetchMock.mock.calls[3]?.[1];
    expect(new Headers(customInit?.headers).get('content-type')).toBe('text/plain');
  });

  it('returns UnexpectedResponse (not NetworkError) on 2xx schema mismatch or invalid JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, value: 'wrong-type' }), { status: 200 }),
    );
    const mismatch = await apiFetch('/api/demo', DemoSchema);
    expect(mismatch._unsafeUnwrapErr()).toEqual({ kind: 'UnexpectedResponse', status: 200 });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('not-json', { status: 200 }));
    const broken = await apiFetch('/api/demo', DemoSchema);
    expect(broken._unsafeUnwrapErr()).toEqual({ kind: 'UnexpectedResponse', status: 200 });
  });

  it('returns structured ApiError for 401 responses and NetworkError when fetch rejects', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'UNAUTHENTICATED',
            message: '認証が必要です',
            fieldErrors: [],
            retryable: false,
          },
        }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      ),
    );
    const unauth = await apiFetch('/api/me', DemoSchema);
    expect(unauth._unsafeUnwrapErr()).toEqual({
      kind: 'ApiError',
      status: 401,
      code: 'UNAUTHENTICATED',
      message: '認証が必要です',
      fieldErrors: [],
      retryable: false,
    });

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    const net = await apiFetch('/api/demo', DemoSchema);
    expect(net._unsafeUnwrapErr()).toEqual({ kind: 'NetworkError' });
  });
});
