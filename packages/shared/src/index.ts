import { z } from 'zod';

export const ROLES = ['admin', 'accounting', 'viewer'] as const;

export const RoleSchema = z.enum(ROLES);
export type Role = z.infer<typeof RoleSchema>;

export const TENANTS = ['tenant-a', 'tenant-b'] as const;
export const TenantIdSchema = z.string().min(1);

export const SessionSchema = z.object({
  tenantId: TenantIdSchema,
  userId: z.string().min(1),
  role: RoleSchema,
});
export type Session = z.infer<typeof SessionSchema>;

export const HealthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.string(),
  session: SessionSchema,
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
