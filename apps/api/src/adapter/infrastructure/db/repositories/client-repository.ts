import type {
  AuthContext,
  KeelDatabaseClient,
  RecordId,
  RecordVersion,
  ScopedQueryResultHKT,
} from '@keel/runtime';
import { createScopedRepo, escapeLikePattern, newInternalError } from '@keel/runtime';
import type { Role } from '@poc/shared';
import { desc, ilike } from 'drizzle-orm';
import { Result } from 'neverthrow';
import { parseClientEntity } from '../../../../domain/client/client.ts';
import type {
  ClientEntity,
  ClientListQuery,
  CreateClientInput,
  UpdateClientInput,
} from '../../../../domain/client/client.type.ts';
import type { ClientRepository } from '../../../../usecase/interfaces/repositories/client-repository.type.ts';
import { clientsTable, type schema } from '../schema.ts';

const parseRow = (row: {
  readonly id: unknown;
  readonly tenantId: unknown;
  readonly companyName: unknown;
  readonly contactName: unknown;
  readonly email: unknown;
  readonly version: unknown;
  readonly createdAt: unknown;
  readonly updatedAt: unknown;
}): Result<ClientEntity, ReturnType<typeof newInternalError>> =>
  parseClientEntity({
    id: row.id,
    tenantId: row.tenantId,
    companyName: row.companyName,
    contactName: row.contactName,
    email: row.email,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }).mapErr(newInternalError);

const parseRows = (
  rows: readonly {
    readonly id: unknown;
    readonly tenantId: unknown;
    readonly companyName: unknown;
    readonly contactName: unknown;
    readonly email: unknown;
    readonly version: unknown;
    readonly createdAt: unknown;
    readonly updatedAt: unknown;
  }[],
): Result<readonly ClientEntity[], ReturnType<typeof newInternalError>> =>
  Result.combine(rows.map(parseRow));

const newCompanyNameFilter = (query: ClientListQuery) =>
  ilike(clientsTable.companyName, `%${escapeLikePattern(query.q)}%`);

export const createClientRepository = <TQueryResult extends ScopedQueryResultHKT>(
  db: KeelDatabaseClient<TQueryResult, typeof schema>,
): ClientRepository => ({
  list: (ctx: AuthContext<Role>, query: ClientListQuery) => {
    const repo = createScopedRepo(db(ctx), ctx, clientsTable);
    const pagination = { page: query.page, limit: query.limit };
    const orderBy = [desc(clientsTable.updatedAt)];
    const listed =
      query.q.length > 0
        ? repo.findMany({
            where: newCompanyNameFilter(query),
            orderBy,
            pagination,
          })
        : repo.findMany({ orderBy, pagination });
    return listed.andThen(parseRows);
  },
  count: (ctx: AuthContext<Role>, query: ClientListQuery) => {
    const repo = createScopedRepo(db(ctx), ctx, clientsTable);
    return query.q.length > 0 ? repo.count(newCompanyNameFilter(query)) : repo.count();
  },
  findById: (ctx: AuthContext<Role>, id: RecordId) => {
    const repo = createScopedRepo(db(ctx), ctx, clientsTable);
    return repo.findById(id).andThen(parseRow);
  },
  create: (ctx: AuthContext<Role>, input: CreateClientInput) => {
    const repo = createScopedRepo(db(ctx), ctx, clientsTable);
    return repo.insert(input).andThen(parseRow);
  },
  update: (ctx: AuthContext<Role>, id: RecordId, input: UpdateClientInput) => {
    const repo = createScopedRepo(db(ctx), ctx, clientsTable);
    return repo
      .update(id, input.version, {
        companyName: input.companyName,
        contactName: input.contactName,
        email: input.email,
      })
      .andThen(parseRow);
  },
  delete: (ctx: AuthContext<Role>, id: RecordId, version: RecordVersion) => {
    const repo = createScopedRepo(db(ctx), ctx, clientsTable);
    return repo.softDelete(id, version).andThen(parseRow);
  },
});
