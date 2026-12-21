import {
  type CanaryToken,
  defineSeedScenarios,
  type InternalError,
  newInternalError,
  parseCanaryToken,
  parseTenantId,
  parseUserId,
  qaId,
  type SeedCount,
  SeedCountSchema,
  type SeedEntityCounts,
  type SeedEntityLabel,
  SeedEntityLabelSchema,
  type SeedEntityRef,
  SeedEntityRefSchema,
  type SeedEpoch,
  SeedEpochSchema,
  type SeedScenarioName,
  SeedScenarioNameSchema,
  type SeedScenarioRegistry,
  type TenantId,
  type UserId,
  validateSeedManifest,
  validateZodSchema,
} from '@keel/runtime';
import type { Role } from '@poc/shared';
import { sql } from 'drizzle-orm';
import { err, Result, ResultAsync } from 'neverthrow';
import {
  ClientCountRowSchema,
  PgTableNameRowSchema,
  type PocSeedManifest,
  type SeedDatabase,
} from './seed.type.ts';

const DEFAULT_EPOCH = '2026-03-31T15:30:00.000Z';
const TENANT_A_CANARY = 'cnrya9k2m4';
const TENANT_B_CANARY = 'cnryb7f4k2';
const PAGINATED_ACTIVE_COUNT = 21;
const TENANT_B_ACTIVE_COUNT = 3;

const parseRequiredTenantId = (value: string): Result<TenantId, InternalError> =>
  parseTenantId(value).mapErr(newInternalError);

const parseRequiredUserId = (value: string): Result<UserId, InternalError> =>
  parseUserId(value).mapErr(newInternalError);

const parseRequiredCanary = (value: string): Result<CanaryToken, InternalError> =>
  parseCanaryToken(value).mapErr(newInternalError);

const parseRequiredEpoch = (value: string): Result<SeedEpoch, InternalError> =>
  validateZodSchema(SeedEpochSchema, value).mapErr(newInternalError);

const parseRequiredScenario = (value: string): Result<SeedScenarioName, InternalError> =>
  validateZodSchema(SeedScenarioNameSchema, value).mapErr(newInternalError);

const parseRequiredCount = (value: number): Result<SeedCount, InternalError> =>
  validateZodSchema(SeedCountSchema, value).mapErr(newInternalError);

const parseRequiredLabel = (value: string): Result<SeedEntityLabel, InternalError> =>
  validateZodSchema(SeedEntityLabelSchema, value).mapErr(newInternalError);

const buildCounts = (input: {
  readonly active: number;
  readonly softDeleted: number;
}): Result<SeedEntityCounts, InternalError> =>
  Result.combine([parseRequiredCount(input.active), parseRequiredCount(input.softDeleted)]).map(
    ([parsedActive, parsedSoftDeleted]) => ({
      active: parsedActive,
      softDeleted: parsedSoftDeleted,
    }),
  );

const buildEntityRef = (input: {
  readonly id: ReturnType<typeof qaId>;
  readonly state: 'active' | 'softDeleted';
  readonly version: number;
  readonly label: string;
}): Result<SeedEntityRef, InternalError> =>
  parseRequiredLabel(input.label).andThen((label) =>
    validateZodSchema(SeedEntityRefSchema, { ...input, label }).mapErr(newInternalError),
  );

const buildTenantUsers = (
  tenantId: string,
): Result<Readonly<Record<Role, UserId>>, InternalError> =>
  Result.combine([
    parseRequiredUserId(`user-admin-${tenantId}`),
    parseRequiredUserId(`user-accounting-${tenantId}`),
    parseRequiredUserId(`user-viewer-${tenantId}`),
  ]).map(([admin, accounting, viewer]) => ({ admin, accounting, viewer }));

const buildTenants = (): Result<PocSeedManifest['tenants'], InternalError> =>
  Result.combine([
    parseRequiredTenantId('tenant-a'),
    parseRequiredCanary(TENANT_A_CANARY),
    buildTenantUsers('tenant-a'),
    parseRequiredTenantId('tenant-b'),
    parseRequiredCanary(TENANT_B_CANARY),
    buildTenantUsers('tenant-b'),
  ]).map(([tenantAId, canaryA, usersA, tenantBId, canaryB, usersB]) => ({
    'tenant-a': { tenantId: tenantAId, canary: canaryA, users: usersA },
    'tenant-b': { tenantId: tenantBId, canary: canaryB, users: usersB },
  }));

const truncateAllPublicTables = (db: SeedDatabase): ResultAsync<void, InternalError> =>
  ResultAsync.fromPromise(
    db.execute(sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`),
    newInternalError,
  )
    .andThen((result) =>
      Result.combine(
        result.rows.map((row) =>
          validateZodSchema(PgTableNameRowSchema, row).mapErr(newInternalError),
        ),
      ),
    )
    .map((rows) => rows.map((row) => row.tablename).filter((name) => !name.startsWith('__drizzle')))
    .andThen((tables) => {
      if (tables.length === 0) {
        return ResultAsync.fromSafePromise(Promise.resolve());
      }
      const identifiers = tables.map(
        (table) => sql`${sql.identifier('public')}.${sql.identifier(table)}`,
      );
      return ResultAsync.fromPromise(
        db.execute(sql`TRUNCATE TABLE ${sql.join(identifiers, sql`, `)} RESTART IDENTITY CASCADE`),
        newInternalError,
      ).map(() => undefined);
    });

const insertClientRow = (
  db: SeedDatabase,
  input: {
    readonly id: ReturnType<typeof qaId>;
    readonly tenantId: string;
    readonly version: number;
    readonly deletedAt: string | null;
    readonly companyName: string;
    readonly contactName: string;
    readonly email: string;
  },
): ResultAsync<void, InternalError> =>
  ResultAsync.fromPromise(
    db.execute(sql`
      INSERT INTO "public"."clients" (
        id, tenant_id, version, created_at, updated_at, deleted_at,
        company_name, contact_name, email
      ) VALUES (
        ${input.id}, ${input.tenantId}, ${input.version}, ${DEFAULT_EPOCH}, ${DEFAULT_EPOCH},
        ${input.deletedAt}, ${input.companyName}, ${input.contactName}, ${input.email}
      )
    `),
    newInternalError,
  ).map(() => undefined);

const insertDefaultClients = (db: SeedDatabase): ResultAsync<void, InternalError> => {
  const tenantAActive = Array.from({ length: PAGINATED_ACTIVE_COUNT }, (_, index) => {
    const n = index + 1;
    const padded = String(n).padStart(2, '0');
    return insertClientRow(db, {
      id: qaId('tenant-a', 'clients', n),
      tenantId: 'tenant-a',
      version: n === 1 ? 3 : 1,
      deletedAt: null,
      companyName: `Client Alpha ${padded} ${TENANT_A_CANARY}`,
      contactName: `Alpha Contact ${padded}`,
      email: `client-a-${padded}-${TENANT_A_CANARY}@example.test`,
    });
  });
  const tenantAArchived = insertClientRow(db, {
    id: qaId('tenant-a', 'clients', 99),
    tenantId: 'tenant-a',
    version: 1,
    deletedAt: DEFAULT_EPOCH,
    companyName: `Archived Alpha ${TENANT_A_CANARY}`,
    contactName: 'Archived Contact',
    email: `archived-a-${TENANT_A_CANARY}@example.test`,
  });
  const tenantBActive = Array.from({ length: TENANT_B_ACTIVE_COUNT }, (_, index) => {
    const n = index + 1;
    const padded = String(n).padStart(2, '0');
    return insertClientRow(db, {
      id: qaId('tenant-b', 'clients', n),
      tenantId: 'tenant-b',
      version: n === 1 ? 2 : 1,
      deletedAt: null,
      companyName: `Client Beta ${padded} ${TENANT_B_CANARY}`,
      contactName: `Beta Contact ${padded}`,
      email: `client-b-${padded}-${TENANT_B_CANARY}@example.test`,
    });
  });
  return ResultAsync.combine([...tenantAActive, tenantAArchived, ...tenantBActive]).map(
    () => undefined,
  );
};

export const measureClientCounts = (
  db: SeedDatabase,
): ResultAsync<
  {
    readonly 'tenant-a': { readonly active: number; readonly softDeleted: number };
    readonly 'tenant-b': { readonly active: number; readonly softDeleted: number };
  },
  InternalError
> =>
  ResultAsync.fromPromise(
    db.execute(sql`
      SELECT
        COUNT(*) FILTER (WHERE tenant_id = 'tenant-a' AND deleted_at IS NULL)::int AS tenant_a_active,
        COUNT(*) FILTER (WHERE tenant_id = 'tenant-a' AND deleted_at IS NOT NULL)::int AS tenant_a_soft_deleted,
        COUNT(*) FILTER (WHERE tenant_id = 'tenant-b' AND deleted_at IS NULL)::int AS tenant_b_active,
        COUNT(*) FILTER (WHERE tenant_id = 'tenant-b' AND deleted_at IS NOT NULL)::int AS tenant_b_soft_deleted
      FROM "public"."clients"
    `),
    newInternalError,
  ).andThen((result) => {
    const row = result.rows[0];
    if (result.rows.length !== 1 || row === undefined) {
      return err(newInternalError('取引先件数の集計結果が 1 行ではありません'));
    }
    return validateZodSchema(ClientCountRowSchema, row)
      .mapErr(newInternalError)
      .map((counts) => ({
        'tenant-a': {
          active: counts.tenant_a_active,
          softDeleted: counts.tenant_a_soft_deleted,
        },
        'tenant-b': {
          active: counts.tenant_b_active,
          softDeleted: counts.tenant_b_soft_deleted,
        },
      }));
  });

const buildDefaultManifest = (clientCounts: {
  readonly 'tenant-a': { readonly active: number; readonly softDeleted: number };
  readonly 'tenant-b': { readonly active: number; readonly softDeleted: number };
}): Result<PocSeedManifest, InternalError> =>
  Result.combine([
    parseRequiredScenario('default'),
    parseRequiredEpoch(DEFAULT_EPOCH),
    buildTenants(),
    buildEntityRef({
      id: qaId('tenant-a', 'samples', 1),
      state: 'active',
      version: 3,
      label: `Baseline Alpha ${TENANT_A_CANARY}`,
    }),
    buildEntityRef({
      id: qaId('tenant-a', 'samples', 99),
      state: 'softDeleted',
      version: 1,
      label: `Archived Alpha ${TENANT_A_CANARY}`,
    }),
    buildEntityRef({
      id: qaId('tenant-b', 'samples', 1),
      state: 'active',
      version: 2,
      label: `Baseline Beta ${TENANT_B_CANARY}`,
    }),
    buildEntityRef({
      id: qaId('tenant-a', 'clients', 1),
      state: 'active',
      version: 3,
      label: `Client Alpha 01 ${TENANT_A_CANARY}`,
    }),
    buildEntityRef({
      id: qaId('tenant-a', 'clients', 99),
      state: 'softDeleted',
      version: 1,
      label: `Archived Alpha ${TENANT_A_CANARY}`,
    }),
    buildEntityRef({
      id: qaId('tenant-b', 'clients', 1),
      state: 'active',
      version: 2,
      label: `Client Beta 01 ${TENANT_B_CANARY}`,
    }),
    buildCounts({ active: PAGINATED_ACTIVE_COUNT, softDeleted: 1 }),
    buildCounts({ active: TENANT_B_ACTIVE_COUNT, softDeleted: 0 }),
    buildCounts(clientCounts['tenant-a']),
    buildCounts(clientCounts['tenant-b']),
  ])
    .map(
      ([
        scenario,
        epoch,
        tenants,
        primaryA,
        archivedA,
        primaryB,
        clientPrimaryA,
        clientArchivedA,
        clientPrimaryB,
        countsA,
        countsB,
        clientCountsA,
        clientCountsB,
      ]): PocSeedManifest => ({
        schemaVersion: 1,
        scenario,
        epoch,
        tenants,
        entities: {
          'tenant-a': {
            samples: { primary: primaryA, archived: archivedA },
            clients: { primary: clientPrimaryA, archived: clientArchivedA },
          },
          'tenant-b': {
            samples: { primary: primaryB },
            clients: { primary: clientPrimaryB },
          },
        },
        counts: {
          'tenant-a': { samples: countsA, clients: clientCountsA },
          'tenant-b': { samples: countsB, clients: clientCountsB },
        },
      }),
    )
    .andThen((manifest) => validateSeedManifest(manifest).mapErr(newInternalError));

const buildEmptyManifest = (): Result<PocSeedManifest, InternalError> =>
  Result.combine([
    parseRequiredScenario('empty'),
    parseRequiredEpoch(DEFAULT_EPOCH),
    buildTenants(),
    buildCounts({ active: 0, softDeleted: 0 }),
  ])
    .map(
      ([scenario, epoch, tenants, zeroCounts]): PocSeedManifest => ({
        schemaVersion: 1,
        scenario,
        epoch,
        tenants,
        entities: {
          'tenant-a': { samples: {}, clients: {} },
          'tenant-b': { samples: {}, clients: {} },
        },
        counts: {
          'tenant-a': { samples: zeroCounts, clients: zeroCounts },
          'tenant-b': { samples: zeroCounts, clients: zeroCounts },
        },
      }),
    )
    .andThen((manifest) => validateSeedManifest(manifest).mapErr(newInternalError));

export const createSeedRegistry = (
  db: SeedDatabase,
): SeedScenarioRegistry<'default' | 'empty', PocSeedManifest, InternalError> =>
  defineSeedScenarios({
    default: (): ResultAsync<PocSeedManifest, InternalError> =>
      truncateAllPublicTables(db)
        .andThen(() => insertDefaultClients(db))
        .andThen(() => measureClientCounts(db))
        .andThen((clientCounts) => buildDefaultManifest(clientCounts)),
    empty: (): ResultAsync<PocSeedManifest, InternalError> =>
      truncateAllPublicTables(db).andThen(() => buildEmptyManifest()),
  });
