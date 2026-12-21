import { z } from '@hono/zod-openapi';
import {
  newIntegerQueryParamSchema,
  PaginationMetaSchema,
  RecordIdSchema,
  RecordVersionSchema,
} from '@keel/runtime';
import {
  ClientEmailSchema,
  CompanyNameSchema,
  ContactNameSchema,
} from '../../../domain/client/client.type.ts';

export const ClientTimestampSchema = z
  .string()
  .datetime({ offset: true })
  .regex(/(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/)
  .refine((value) => !Number.isNaN(Date.parse(value)))
  .brand<'ClientTimestamp'>();
export type ClientTimestamp = z.infer<typeof ClientTimestampSchema>;

export const ClientDtoSchema = z
  .object({
    id: RecordIdSchema,
    companyName: CompanyNameSchema,
    contactName: ContactNameSchema,
    email: ClientEmailSchema,
    version: RecordVersionSchema,
    createdAt: ClientTimestampSchema,
    updatedAt: ClientTimestampSchema,
  })
  .strict()
  .readonly();
export type ClientDto = z.infer<typeof ClientDtoSchema>;

export const PaginatedClientDtosSchema = z
  .object({
    items: z.array(ClientDtoSchema).readonly(),
    pagination: PaginationMetaSchema,
  })
  .strict()
  .readonly();
export type PaginatedClientDtos = z.infer<typeof PaginatedClientDtosSchema>;

export const DeleteClientResponseSchema = z
  .object({
    id: RecordIdSchema,
    deleted: z.literal(true),
  })
  .strict()
  .readonly();
export type DeleteClientResponse = z.infer<typeof DeleteClientResponseSchema>;

export const ClientIdParamsSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict()
  .readonly();
export type ClientIdParams = z.infer<typeof ClientIdParamsSchema>;

export const DeleteClientQuerySchema = z
  .object({
    version: newIntegerQueryParamSchema({ min: 1 }),
  })
  .strict()
  .readonly();
export type DeleteClientQuery = z.infer<typeof DeleteClientQuerySchema>;

export const ClientListQueryRouteSchema = z
  .object({
    page: newIntegerQueryParamSchema({ min: 1, defaultValue: 1 }),
    limit: newIntegerQueryParamSchema({ min: 1, max: 100, defaultValue: 20 }),
    q: z.string().trim().max(200).optional().default(''),
  })
  .strict()
  .readonly();
