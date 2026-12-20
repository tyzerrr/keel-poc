import { PageLimitSchema, PageNumberSchema, PaginationMetaSchema } from '@keel/runtime/pagination';
import { z } from 'zod';

export const ClientIdSchema = z.string().uuid().brand<'ClientId'>();
export type ClientId = z.infer<typeof ClientIdSchema>;

export const CompanyNameSchema = z.string().trim().min(1).max(200).brand<'CompanyName'>();
export type CompanyName = z.infer<typeof CompanyNameSchema>;

export const ContactNameSchema = z.string().trim().min(1).max(100).brand<'ContactName'>();
export type ContactName = z.infer<typeof ContactNameSchema>;

export const ClientEmailSchema = z.string().trim().min(1).max(254).email().brand<'ClientEmail'>();
export type ClientEmail = z.infer<typeof ClientEmailSchema>;

export const ClientVersionSchema = z.number().int().min(1).safe().brand<'ClientVersion'>();
export type ClientVersion = z.infer<typeof ClientVersionSchema>;

export const ClientSearchQuerySchema = z.string().trim().max(200).brand<'ClientSearchQuery'>();
export type ClientSearchQuery = z.infer<typeof ClientSearchQuerySchema>;

export const ClientTimestampSchema = z
  .string()
  .datetime({ offset: true })
  .regex(/(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/)
  .refine((value) => !Number.isNaN(Date.parse(value)))
  .brand<'ClientTimestamp'>();
export type ClientTimestamp = z.infer<typeof ClientTimestampSchema>;

export const ClientSchema = z
  .object({
    id: ClientIdSchema,
    companyName: CompanyNameSchema,
    contactName: ContactNameSchema,
    email: ClientEmailSchema,
    version: ClientVersionSchema,
    createdAt: ClientTimestampSchema,
    updatedAt: ClientTimestampSchema,
  })
  .strict()
  .readonly();
export type Client = z.infer<typeof ClientSchema>;

export const PaginatedClientsSchema = z
  .object({
    items: z.array(ClientSchema).readonly(),
    pagination: PaginationMetaSchema,
  })
  .strict()
  .readonly();
export type PaginatedClients = z.infer<typeof PaginatedClientsSchema>;

export const CreateClientInputSchema = z
  .object({
    companyName: CompanyNameSchema,
    contactName: ContactNameSchema,
    email: ClientEmailSchema,
  })
  .strict()
  .readonly();
export type CreateClientInput = z.infer<typeof CreateClientInputSchema>;

export const UpdateClientInputSchema = z
  .object({
    version: ClientVersionSchema,
    companyName: CompanyNameSchema,
    contactName: ContactNameSchema,
    email: ClientEmailSchema,
  })
  .strict()
  .readonly();
export type UpdateClientInput = z.infer<typeof UpdateClientInputSchema>;

export const DeleteClientResponseSchema = z
  .object({
    id: ClientIdSchema,
    deleted: z.literal(true),
  })
  .strict()
  .readonly();
export type DeleteClientResponse = z.infer<typeof DeleteClientResponseSchema>;

export const ClientListQuerySchema = z
  .object({
    page: PageNumberSchema,
    limit: PageLimitSchema,
    q: ClientSearchQuerySchema,
  })
  .strict()
  .readonly();
export type ClientListQuery = z.infer<typeof ClientListQuerySchema>;

export type ClientFormModalState =
  | { readonly kind: 'closed' }
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly client: Client };

export type ClientFormModalProps = {
  readonly state: ClientFormModalState;
  readonly onClose: () => void;
  readonly onSaved: () => void;
};

export type ClientDetailModalState =
  | { readonly kind: 'closed' }
  | { readonly kind: 'open'; readonly clientId: ClientId };

export type ClientDetailModalProps = {
  readonly state: ClientDetailModalState;
  readonly canMutate: boolean;
  readonly onClose: () => void;
  readonly onEdit: (client: Client) => void;
  readonly onDeleted: () => void;
};
