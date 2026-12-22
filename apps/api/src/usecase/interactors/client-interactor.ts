import {
  type AuthContext,
  buildPaginatedResponse,
  type RecordId,
  type RecordVersion,
} from '@keel/runtime';
import type { Role } from '@poc/shared';
import type { ResultAsync } from 'neverthrow';
import type {
  ClientEntity,
  ClientListQuery,
  CreateClientInput,
  UpdateClientInput,
} from '../../domain/client/client.type.ts';
import type {
  CreateClientError,
  DeleteClientError,
  DeleteClientResult,
  GetClientByIdError,
  ListClientsError,
  PaginatedClients,
  UpdateClientError,
} from '../interfaces/client-usecase.type.ts';
import type { AppContainer } from '../interfaces/container.type.ts';

export const listClients = (
  container: AppContainer,
  ctx: AuthContext<Role>,
  query: ClientListQuery,
): ResultAsync<PaginatedClients, ListClientsError> =>
  container.db.readOnlyTransaction(ctx, (txCtx) =>
    container.clientRepository.list(txCtx, query).andThen((items) =>
      container.clientRepository.count(txCtx, query).map((total) =>
        buildPaginatedResponse({
          items,
          query: { page: query.page, limit: query.limit },
          total,
        }),
      ),
    ),
  );

export const getClientById = (
  container: AppContainer,
  ctx: AuthContext<Role>,
  id: RecordId,
): ResultAsync<ClientEntity, GetClientByIdError> => container.clientRepository.findById(ctx, id);

export const createClient = (
  container: AppContainer,
  ctx: AuthContext<Role>,
  input: CreateClientInput,
): ResultAsync<ClientEntity, CreateClientError> => container.clientRepository.create(ctx, input);

export const updateClient = (
  container: AppContainer,
  ctx: AuthContext<Role>,
  id: RecordId,
  input: UpdateClientInput,
): ResultAsync<ClientEntity, UpdateClientError> =>
  container.clientRepository.update(ctx, id, input);

export const deleteClient = (
  container: AppContainer,
  ctx: AuthContext<Role>,
  id: RecordId,
  version: RecordVersion,
): ResultAsync<DeleteClientResult, DeleteClientError> =>
  container.clientRepository.delete(ctx, id, version).map((deleted) => ({
    id: deleted.id,
    deleted: true,
  }));
