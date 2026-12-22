import type {
  AbortedError,
  AlreadyExistsError,
  InternalError,
  InvalidArgumentError,
  NotFoundError,
  PaginatedResponse,
  RecordId,
  UnavailableError,
} from '@keel/runtime';
import type { ClientEntity } from '../../domain/client/client.type.ts';

export type PaginatedClients = PaginatedResponse<ClientEntity>;

export type DeleteClientResult = {
  readonly id: RecordId;
  readonly deleted: true;
};

export type ListClientsError = AbortedError | UnavailableError | InternalError;

export type GetClientByIdError = NotFoundError | UnavailableError | InternalError;

export type CreateClientError =
  AlreadyExistsError | InvalidArgumentError | UnavailableError | InternalError;

export type UpdateClientError =
  | NotFoundError
  | AbortedError
  | AlreadyExistsError
  | InvalidArgumentError
  | UnavailableError
  | InternalError;

export type DeleteClientError = NotFoundError | AbortedError | UnavailableError | InternalError;
