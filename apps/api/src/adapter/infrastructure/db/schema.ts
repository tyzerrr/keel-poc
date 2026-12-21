import { keelBaseColumns } from '@keel/runtime/table';
import { index, pgTable, text } from 'drizzle-orm/pg-core';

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

export const schema = Object.freeze({ clients: clientsTable });
