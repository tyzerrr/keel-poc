import { newUnavailableError } from '@keel/runtime';
import { errAsync } from 'neverthrow';
import type { AppContainer } from '../../usecase/interfaces/container.type.ts';
import type { ClientRepository } from '../../usecase/interfaces/repositories/client-repository.type.ts';
import type { AppDatabase } from '../infrastructure/db/client.type.ts';
import { createClientRepository } from '../infrastructure/db/repositories/client-repository.ts';

const unavailable = () => errAsync(newUnavailableError());

const unavailableClientRepository: ClientRepository = {
  list: unavailable,
  count: unavailable,
  findById: unavailable,
  create: unavailable,
  update: unavailable,
  delete: unavailable,
};

export const createAppContainer = (db: AppDatabase): AppContainer => ({
  clientRepository: createClientRepository(db),
});

export const createUnavailableAppContainer = (): AppContainer => ({
  clientRepository: unavailableClientRepository,
});
