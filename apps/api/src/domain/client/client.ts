import {
  type InvalidArgumentError,
  parseRecordId,
  parseRecordVersion,
  type RecordId,
  type RecordVersion,
  validateZodSchema,
} from '@keel/runtime';
import type { Result } from 'neverthrow';
import {
  type ClientEmail,
  ClientEmailSchema,
  type ClientEntity,
  ClientEntitySchema,
  type ClientListQuery,
  ClientListQuerySchema,
  type ClientSearchQuery,
  ClientSearchQuerySchema,
  type CompanyName,
  CompanyNameSchema,
  type ContactName,
  ContactNameSchema,
  type CreateClientInput,
  CreateClientInputSchema,
  type UpdateClientInput,
  UpdateClientInputSchema,
} from './client.type.ts';

export const parseCompanyName = (value: unknown): Result<CompanyName, InvalidArgumentError> =>
  validateZodSchema(CompanyNameSchema, value);

export const parseContactName = (value: unknown): Result<ContactName, InvalidArgumentError> =>
  validateZodSchema(ContactNameSchema, value);

export const parseClientEmail = (value: unknown): Result<ClientEmail, InvalidArgumentError> =>
  validateZodSchema(ClientEmailSchema, value);

export const parseClientSearchQuery = (
  value: unknown,
): Result<ClientSearchQuery, InvalidArgumentError> =>
  validateZodSchema(ClientSearchQuerySchema, value);

export const parseCreateClientInput = (
  value: unknown,
): Result<CreateClientInput, InvalidArgumentError> =>
  validateZodSchema(CreateClientInputSchema, value);

export const parseUpdateClientInput = (
  value: unknown,
): Result<UpdateClientInput, InvalidArgumentError> =>
  validateZodSchema(UpdateClientInputSchema, value);

export const parseClientListQuery = (
  value: unknown,
): Result<ClientListQuery, InvalidArgumentError> => validateZodSchema(ClientListQuerySchema, value);

export const parseClientEntity = (value: unknown): Result<ClientEntity, InvalidArgumentError> =>
  validateZodSchema(ClientEntitySchema, value);

export const parseClientId = (value: string): Result<RecordId, InvalidArgumentError> =>
  parseRecordId(value);

export const parseClientVersion = (value: number): Result<RecordVersion, InvalidArgumentError> =>
  parseRecordVersion(value);
