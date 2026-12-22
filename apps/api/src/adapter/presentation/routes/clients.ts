import { createRoute } from '@hono/zod-openapi';
import { type InternalError, newInternalError, validateZodSchema } from '@keel/runtime';
import {
  type KeelApp,
  keelErrorResponses,
  newKeelContext,
  requireIdempotency,
  requireRole,
} from '@keel/runtime/http';
import type { Role } from '@poc/shared';
import { Result } from 'neverthrow';
import {
  parseClientId,
  parseClientListQuery,
  parseClientVersion,
} from '../../../domain/client/client.ts';
import type { ClientEntity } from '../../../domain/client/client.type.ts';
import {
  CreateClientInputSchema,
  UpdateClientInputSchema,
} from '../../../domain/client/client.type.ts';
import {
  createClient,
  deleteClient,
  getClientById,
  listClients,
  updateClient,
} from '../../../usecase/interactors/client-interactor.ts';
import type { PaginatedClients } from '../../../usecase/interfaces/client-usecase.type.ts';
import type { AppContainer } from '../../../usecase/interfaces/container.type.ts';
import {
  type ClientDto,
  ClientDtoSchema,
  ClientIdParamsSchema,
  ClientListQueryRouteSchema,
  ClientTimestampSchema,
  DeleteClientQuerySchema,
  DeleteClientResponseSchema,
  type PaginatedClientDtos,
  PaginatedClientDtosSchema,
} from './clients.type.ts';

const listClientsRoute = createRoute({
  method: 'get',
  path: '/api/clients',
  middleware: [requireRole(['admin', 'accounting', 'viewer'])],
  request: {
    query: ClientListQueryRouteSchema.unwrap(),
  },
  responses: {
    200: {
      description: 'Paginated clients',
      content: { 'application/json': { schema: PaginatedClientDtosSchema } },
    },
    400: keelErrorResponses[400],
    401: keelErrorResponses[401],
    403: keelErrorResponses[403],
    404: keelErrorResponses[404],
    409: keelErrorResponses[409],
    500: keelErrorResponses[500],
    503: keelErrorResponses[503],
  },
});

const getClientRoute = createRoute({
  method: 'get',
  path: '/api/clients/{id}',
  middleware: [requireRole(['admin', 'accounting', 'viewer'])],
  request: {
    params: ClientIdParamsSchema.unwrap(),
  },
  responses: {
    200: {
      description: 'Client detail',
      content: { 'application/json': { schema: ClientDtoSchema } },
    },
    400: keelErrorResponses[400],
    401: keelErrorResponses[401],
    403: keelErrorResponses[403],
    404: keelErrorResponses[404],
    409: keelErrorResponses[409],
    500: keelErrorResponses[500],
    503: keelErrorResponses[503],
  },
});

const createClientRoute = createRoute({
  method: 'post',
  path: '/api/clients',
  middleware: [requireRole(['admin', 'accounting']), requireIdempotency()],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: CreateClientInputSchema } },
    },
  },
  responses: {
    201: {
      description: 'Created client',
      content: { 'application/json': { schema: ClientDtoSchema } },
    },
    400: keelErrorResponses[400],
    401: keelErrorResponses[401],
    403: keelErrorResponses[403],
    404: keelErrorResponses[404],
    409: keelErrorResponses[409],
    500: keelErrorResponses[500],
    503: keelErrorResponses[503],
  },
});

const updateClientRoute = createRoute({
  method: 'patch',
  path: '/api/clients/{id}',
  middleware: [requireRole(['admin', 'accounting']), requireIdempotency()],
  request: {
    params: ClientIdParamsSchema.unwrap(),
    body: {
      required: true,
      content: { 'application/json': { schema: UpdateClientInputSchema } },
    },
  },
  responses: {
    200: {
      description: 'Updated client',
      content: { 'application/json': { schema: ClientDtoSchema } },
    },
    400: keelErrorResponses[400],
    401: keelErrorResponses[401],
    403: keelErrorResponses[403],
    404: keelErrorResponses[404],
    409: keelErrorResponses[409],
    500: keelErrorResponses[500],
    503: keelErrorResponses[503],
  },
});

const deleteClientRoute = createRoute({
  method: 'delete',
  path: '/api/clients/{id}',
  middleware: [requireRole(['admin', 'accounting']), requireIdempotency()],
  request: {
    params: ClientIdParamsSchema.unwrap(),
    query: DeleteClientQuerySchema.unwrap(),
  },
  responses: {
    200: {
      description: 'Soft-deleted client',
      content: { 'application/json': { schema: DeleteClientResponseSchema } },
    },
    400: keelErrorResponses[400],
    401: keelErrorResponses[401],
    403: keelErrorResponses[403],
    404: keelErrorResponses[404],
    409: keelErrorResponses[409],
    500: keelErrorResponses[500],
    503: keelErrorResponses[503],
  },
});

const parseClientDto = (entity: ClientEntity): Result<ClientDto, InternalError> =>
  Result.combine([
    validateZodSchema(ClientTimestampSchema, entity.createdAt.toISOString()).mapErr(
      newInternalError,
    ),
    validateZodSchema(ClientTimestampSchema, entity.updatedAt.toISOString()).mapErr(
      newInternalError,
    ),
  ]).map(([createdAt, updatedAt]) => ({
    id: entity.id,
    companyName: entity.companyName,
    contactName: entity.contactName,
    email: entity.email,
    version: entity.version,
    createdAt,
    updatedAt,
  }));

const newPaginatedClientDtos = (
  page: PaginatedClients,
): Result<PaginatedClientDtos, InternalError> =>
  Result.combine(page.items.map(parseClientDto)).map((items) => ({
    items,
    pagination: page.pagination,
  }));

export const registerClientRoutes = (app: KeelApp<Role>, container: AppContainer): void => {
  app.openapi(listClientsRoute, async (c) => {
    const keel = newKeelContext(c);
    return keel.requireAuth().match(
      async (ctx) =>
        parseClientListQuery(keel.valid('query')).match(
          async (query) =>
            (await listClients(container, ctx, query)).match(
              (page) =>
                newPaginatedClientDtos(page).match(
                  (dtos) => keel.json(dtos, 200),
                  (error) => keel.error(error),
                ),
              (error) => keel.error(error),
            ),
          (error) => keel.error(error),
        ),
      (error) => keel.error(error),
    );
  });

  app.openapi(getClientRoute, async (c) => {
    const keel = newKeelContext(c);
    return keel.requireAuth().match(
      async (ctx) =>
        parseClientId(keel.valid('param').id).match(
          async (id) =>
            (await getClientById(container, ctx, id)).match(
              (entity) =>
                parseClientDto(entity).match(
                  (dto) => keel.json(dto, 200),
                  (error) => keel.error(error),
                ),
              (error) => keel.error(error),
            ),
          (error) => keel.error(error),
        ),
      (error) => keel.error(error),
    );
  });

  app.openapi(createClientRoute, async (c) => {
    const keel = newKeelContext(c);
    return keel.requireAuth().match(
      async (ctx) =>
        (await createClient(container, ctx, keel.valid('json'))).match(
          (entity) =>
            parseClientDto(entity).match(
              (dto) => keel.json(dto, 201),
              (error) => keel.error(error),
            ),
          (error) => keel.error(error),
        ),
      (error) => keel.error(error),
    );
  });

  app.openapi(updateClientRoute, async (c) => {
    const keel = newKeelContext(c);
    return keel.requireAuth().match(
      async (ctx) =>
        parseClientId(keel.valid('param').id).match(
          async (id) =>
            (await updateClient(container, ctx, id, keel.valid('json'))).match(
              (entity) =>
                parseClientDto(entity).match(
                  (dto) => keel.json(dto, 200),
                  (error) => keel.error(error),
                ),
              (error) => keel.error(error),
            ),
          (error) => keel.error(error),
        ),
      (error) => keel.error(error),
    );
  });

  app.openapi(deleteClientRoute, async (c) => {
    const keel = newKeelContext(c);
    return keel.requireAuth().match(
      async (ctx) =>
        parseClientId(keel.valid('param').id)
          .andThen((id) =>
            parseClientVersion(keel.valid('query').version).map((version) => ({ id, version })),
          )
          .match(
            async ({ id, version }) =>
              (await deleteClient(container, ctx, id, version)).match(
                (result) => keel.json(result, 200),
                (error) => keel.error(error),
              ),
            (error) => keel.error(error),
          ),
      (error) => keel.error(error),
    );
  });
};
