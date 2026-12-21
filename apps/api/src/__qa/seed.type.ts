import {
  CanaryTokenSchema,
  SeedEntityCountsSchema,
  SeedEntityRefSchema,
  SeedEpochSchema,
  type SeedManifest,
  SeedScenarioNameSchema,
} from '@keel/runtime';
import { type Role, TenantIdSchema, UserIdSchema } from '@poc/shared';
import type { SQL } from 'drizzle-orm';
import { z } from 'zod';

export type SeedQueryResult = {
  readonly rows: readonly unknown[];
};

export type SeedDatabase = {
  readonly execute: (query: SQL) => Promise<SeedQueryResult>;
};

export const BaselineEntitiesSchema = z
  .object({
    samples: z.record(SeedEntityRefSchema).readonly(),
    clients: z.record(SeedEntityRefSchema).readonly(),
  })
  .strict()
  .readonly();

export type BaselineEntities = z.infer<typeof BaselineEntitiesSchema>;

export type PocSeedManifest = SeedManifest<Role, BaselineEntities>;

const SeedTenantUsersSchema = z
  .object({
    admin: UserIdSchema,
    accounting: UserIdSchema,
    viewer: UserIdSchema,
  })
  .strict()
  .readonly();

const SeedTenantSchema = z
  .object({
    tenantId: TenantIdSchema,
    canary: CanaryTokenSchema,
    users: SeedTenantUsersSchema,
  })
  .strict()
  .readonly();

const BaselineCountsSchema = z
  .object({
    samples: SeedEntityCountsSchema,
    clients: SeedEntityCountsSchema,
  })
  .strict()
  .readonly();

export const PocSeedManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    scenario: SeedScenarioNameSchema,
    epoch: SeedEpochSchema,
    tenants: z
      .object({
        'tenant-a': SeedTenantSchema,
        'tenant-b': SeedTenantSchema,
      })
      .strict()
      .readonly(),
    entities: z
      .object({
        'tenant-a': BaselineEntitiesSchema,
        'tenant-b': BaselineEntitiesSchema,
      })
      .strict()
      .readonly(),
    counts: z
      .object({
        'tenant-a': BaselineCountsSchema,
        'tenant-b': BaselineCountsSchema,
      })
      .strict()
      .readonly(),
  })
  .strict()
  .readonly();

export const PgTableNameRowSchema = z
  .object({
    tablename: z.string().min(1),
  })
  .strict()
  .readonly();

export const ClientCountRowSchema = z
  .object({
    tenant_a_active: z.number().int().nonnegative(),
    tenant_a_soft_deleted: z.number().int().nonnegative(),
    tenant_b_active: z.number().int().nonnegative(),
    tenant_b_soft_deleted: z.number().int().nonnegative(),
  })
  .strict()
  .readonly();

export const QaResetRequestSchema = z
  .object({
    scenario: z.string().min(1).default('default'),
  })
  .strict()
  .readonly();
