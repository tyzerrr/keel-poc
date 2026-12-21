import type { ClientRepository } from './repositories/client-repository.type.ts';

export type AppContainer = {
  readonly clientRepository: ClientRepository;
};
