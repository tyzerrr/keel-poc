import {
  createKeelDatabase,
  createPostgresIdempotencyStore,
  createUnavailableIdempotencyStore,
  createUnavailableKeelDatabase,
  newUnavailableError,
  type ScopedQueryResultHKT,
  type ScopedRepoDb,
} from '@keel/runtime';
import { errAsync } from 'neverthrow';
import type { AppContainer } from '../../usecase/interfaces/container.type.ts';
import type { ClientRepository } from '../../usecase/interfaces/repositories/client-repository.type.ts';
import { createClientRepository } from '../infrastructure/db/repositories/client-repository.ts';
import { idempotencyKeysTable, type schema } from '../infrastructure/db/schema.ts';

const unavailable = () => errAsync(newUnavailableError());

const unavailableClientRepository: ClientRepository = {
  list: unavailable,
  count: unavailable,
  findById: unavailable,
  create: unavailable,
  update: unavailable,
  delete: unavailable,
};

export const createAppContainer = <TQueryResult extends ScopedQueryResultHKT>(
  rawDb: ScopedRepoDb<TQueryResult, typeof schema>,
): AppContainer => {
  const db = createKeelDatabase(rawDb);
  return {
    db,
    clientRepository: createClientRepository(db),
    idempotencyStore: createPostgresIdempotencyStore(rawDb, idempotencyKeysTable),
  };
};

export const createUnavailableAppContainer = (): AppContainer => ({
  db: createUnavailableKeelDatabase(),
  clientRepository: unavailableClientRepository,
  idempotencyStore: createUnavailableIdempotencyStore(),
});
