import type { IdempotencyStore, KeelDatabase } from '@keel/runtime';
import type { ClientRepository } from './repositories/client-repository.type.ts';

export type AppContainer = {
  readonly db: KeelDatabase;
  readonly clientRepository: ClientRepository;
  readonly idempotencyStore: IdempotencyStore;
};
