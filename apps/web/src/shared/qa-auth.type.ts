import { z } from 'zod';

export const QA_TENANT_OPTIONS = ['tenant-a', 'tenant-b'] as const;

export const QaTenantOptionSchema = z.enum(QA_TENANT_OPTIONS);
export type QaTenantOption = z.infer<typeof QaTenantOptionSchema>;

export type TenantSelectValue = '' | QaTenantOption;
