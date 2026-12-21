import type {
  AbortedError,
  AlreadyExistsError,
  AuthContext,
  InternalError,
  InvalidArgumentError,
  NotFoundError,
  RecordId,
  RecordVersion,
  TotalCount,
  UnavailableError,
} from '@keel/runtime';
import type { Role } from '@poc/shared';
import type { ResultAsync } from 'neverthrow';
import type {
  ClientEntity,
  ClientListQuery,
  CreateClientInput,
  UpdateClientInput,
} from '../../../domain/client/client.type.ts';

export type ClientRepository = {
  readonly list: (
    ctx: AuthContext<Role>,
    query: ClientListQuery,
  ) => ResultAsync<readonly ClientEntity[], UnavailableError | InternalError>;
  readonly count: (
    ctx: AuthContext<Role>,
    query: ClientListQuery,
  ) => ResultAsync<TotalCount, UnavailableError | InternalError>;
  readonly findById: (
    ctx: AuthContext<Role>,
    id: RecordId,
  ) => ResultAsync<ClientEntity, NotFoundError | UnavailableError | InternalError>;
  readonly create: (
    ctx: AuthContext<Role>,
    input: CreateClientInput,
  ) => ResultAsync<
    ClientEntity,
    AlreadyExistsError | InvalidArgumentError | UnavailableError | InternalError
  >;
  readonly update: (
    ctx: AuthContext<Role>,
    id: RecordId,
    input: UpdateClientInput,
  ) => ResultAsync<
    ClientEntity,
    | NotFoundError
    | AbortedError
    | AlreadyExistsError
    | InvalidArgumentError
    | UnavailableError
    | InternalError
  >;
  readonly delete: (
    ctx: AuthContext<Role>,
    id: RecordId,
    version: RecordVersion,
  ) => ResultAsync<ClientEntity, NotFoundError | AbortedError | UnavailableError | InternalError>;
};
