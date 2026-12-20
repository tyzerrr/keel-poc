import { TenantIdSchema, UserIdSchema } from '@keel/runtime/auth-context';
import { z } from 'zod';

export const ROLES = ['admin', 'accounting', 'viewer'] as const;

export const RoleSchema = z.enum(ROLES);
export type Role = z.infer<typeof RoleSchema>;

export const ServiceNameSchema = z.string().min(1).brand<'ServiceName'>();
export type ServiceName = z.infer<typeof ServiceNameSchema>;

export const QaRunIdValueSchema = z
  .string()
  .min(1)
  .regex(/^[A-Za-z0-9._-]+$/)
  .brand<'QaRunIdValue'>();
export type QaRunIdValue = z.infer<typeof QaRunIdValueSchema>;

export const SessionSchema = z
  .object({
    tenantId: TenantIdSchema,
    userId: UserIdSchema,
    role: RoleSchema,
  })
  .strict()
  .readonly();
export type Session = z.infer<typeof SessionSchema>;

export const HealthResponseSchema = z
  .object({
    ok: z.literal(true),
    service: ServiceNameSchema,
    runId: QaRunIdValueSchema.nullable(),
  })
  .strict()
  .readonly();
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const MeResponseSchema = z
  .object({
    session: SessionSchema,
  })
  .strict()
  .readonly();
export type MeResponse = z.infer<typeof MeResponseSchema>;
