import { sql } from 'drizzle-orm';
import { db } from '../db/client.js';

export type SeedScenarioHandler = () => Promise<Record<string, unknown>>;

const seedHandlers = new Map<string, SeedScenarioHandler>();

export function registerSeedScenario(name: string, handler: SeedScenarioHandler): void {
  seedHandlers.set(name, handler);
}

export async function resetDatabaseAndSeed(scenario = 'default'): Promise<Record<string, unknown>> {
  const result = await db.execute<{ tablename: string }>(
    sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
  );
  const tables = result.rows
    .map((r) => r.tablename)
    .filter((name) => !name.startsWith('__drizzle'));

  if (tables.length > 0) {
    const quoted = tables.map((t) => `"${t}"`).join(', ');
    await db.execute(sql.raw(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`));
  }

  const handler = seedHandlers.get(scenario);
  const seeded = handler ? await handler() : {};
  return { ok: true, scenario, truncatedTables: tables, seeded };
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] !== undefined &&
  process.argv[1].endsWith('seed.ts');

if (isDirectRun) {
  resetDatabaseAndSeed(process.argv[2] ?? 'default')
    .then((summary) => {
      console.log(JSON.stringify(summary));
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
