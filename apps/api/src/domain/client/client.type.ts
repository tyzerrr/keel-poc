import {
  PageLimitSchema,
  PageNumberSchema,
  RecordIdSchema,
  RecordVersionSchema,
  TenantIdSchema,
} from '@keel/runtime';
import { z } from 'zod';

const INTEGER_STRING = /^-?\d+$/;

export const CompanyNameSchema = z.string().trim().min(1).max(200).brand<'CompanyName'>();
export type CompanyName = z.infer<typeof CompanyNameSchema>;

export const ContactNameSchema = z.string().trim().min(1).max(100).brand<'ContactName'>();
export type ContactName = z.infer<typeof ContactNameSchema>;

export const ClientEmailSchema = z.string().trim().min(1).max(254).email().brand<'ClientEmail'>();
export type ClientEmail = z.infer<typeof ClientEmailSchema>;

export const ClientSearchQuerySchema = z.string().trim().max(200).brand<'ClientSearchQuery'>();
export type ClientSearchQuery = z.infer<typeof ClientSearchQuerySchema>;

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
    version: RecordVersionSchema,
    companyName: CompanyNameSchema,
    contactName: ContactNameSchema,
    email: ClientEmailSchema,
  })
  .strict()
  .readonly();
export type UpdateClientInput = z.infer<typeof UpdateClientInputSchema>;

export const ClientListQuerySchema = z
  .object({
    page: z
      .preprocess(
        (value) =>
          typeof value === 'string' && INTEGER_STRING.test(value) ? Number(value) : value,
        z.number({ invalid_type_error: 'ページ番号は1以上の整数で指定してください' }),
      )
      .default(1)
      .pipe(PageNumberSchema),
    limit: z
      .preprocess(
        (value) =>
          typeof value === 'string' && INTEGER_STRING.test(value) ? Number(value) : value,
        z.number({ invalid_type_error: '取得件数は1以上100以下の整数で指定してください' }),
      )
      .default(20)
      .pipe(PageLimitSchema),
    q: z.preprocess((value) => (value === undefined ? '' : value), ClientSearchQuerySchema),
  })
  .strict()
  .readonly();
export type ClientListQuery = z.infer<typeof ClientListQuerySchema>;

export const ClientEntitySchema = z
  .object({
    id: RecordIdSchema,
    tenantId: TenantIdSchema,
    companyName: CompanyNameSchema,
    contactName: ContactNameSchema,
    email: ClientEmailSchema,
    version: RecordVersionSchema,
    createdAt: z.date(),
    updatedAt: z.date(),
  })
  .strict()
  .readonly();
export type ClientEntity = z.infer<typeof ClientEntitySchema>;
