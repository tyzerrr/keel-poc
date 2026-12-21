import { keelBaseColumns, keelIdempotencyColumns } from '@keel/runtime/table';
import { isNull } from 'drizzle-orm';
import { index, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core';

export const clientsTable = pgTable(
  'clients',
  {
    ...keelBaseColumns(),
    companyName: text('company_name').notNull(),
    contactName: text('contact_name').notNull(),
    email: text('email').notNull(),
  },
  (t) => [index('clients_tenant_updated_idx').on(t.tenantId, t.updatedAt)],
);

export const idempotencyKeysTable = pgTable(
  'idempotency_keys',
  {
    ...keelBaseColumns(),
    ...keelIdempotencyColumns(),
  },
  (t) => [
    uniqueIndex('idempotency_keys_active_unique_idx')
      .on(t.tenantId, t.idempotencyScope, t.idempotencyKey)
      .where(isNull(t.deletedAt)),
  ],
);

export const schema = Object.freeze({
  clients: clientsTable,
  idempotencyKeys: idempotencyKeysTable,
});
