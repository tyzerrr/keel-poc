import { IDEMPOTENCY_KEY_HEADER, type IdempotencyKey } from '@keel/runtime/idempotency';
import type { ApiError } from '@keel/ui';
import { type MeResponse, MeResponseSchema } from '@poc/shared';
import type { ResultAsync } from 'neverthrow';
import { apiFetch } from '../../shared/api-client.ts';
import {
  type Client,
  type ClientId,
  type ClientListQuery,
  ClientSchema,
  type ClientVersion,
  type CreateClientInput,
  type DeleteClientResponse,
  DeleteClientResponseSchema,
  type PaginatedClients,
  PaginatedClientsSchema,
  type UpdateClientInput,
} from './clients.type.ts';

export const fetchCurrentSessionMe = (): ResultAsync<MeResponse, ApiError> =>
  apiFetch('/api/me', MeResponseSchema);

export const fetchClients = (query: ClientListQuery): ResultAsync<PaginatedClients, ApiError> => {
  const params = new URLSearchParams();
  params.set('page', String(query.page));
  params.set('limit', String(query.limit));
  if (query.q.length > 0) {
    params.set('q', query.q);
  }
  return apiFetch(`/api/clients?${params.toString()}`, PaginatedClientsSchema);
};

export const fetchClientById = (id: ClientId): ResultAsync<Client, ApiError> =>
  apiFetch(`/api/clients/${id}`, ClientSchema);

export const createClient = (
  input: CreateClientInput,
  idempotencyKey: IdempotencyKey,
): ResultAsync<Client, ApiError> =>
  apiFetch('/api/clients', ClientSchema, {
    method: 'POST',
    headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
    body: JSON.stringify(input),
  });

export const updateClient = (
  id: ClientId,
  input: UpdateClientInput,
  idempotencyKey: IdempotencyKey,
): ResultAsync<Client, ApiError> =>
  apiFetch(`/api/clients/${id}`, ClientSchema, {
    method: 'PATCH',
    headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
    body: JSON.stringify(input),
  });

export const deleteClient = (
  id: ClientId,
  version: ClientVersion,
  idempotencyKey: IdempotencyKey,
): ResultAsync<DeleteClientResponse, ApiError> => {
  const params = new URLSearchParams();
  params.set('version', String(version));
  return apiFetch(`/api/clients/${id}?${params.toString()}`, DeleteClientResponseSchema, {
    method: 'DELETE',
    headers: { [IDEMPOTENCY_KEY_HEADER]: idempotencyKey },
  });
};
