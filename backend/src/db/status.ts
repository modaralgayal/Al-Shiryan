import 'dotenv/config';
import { pendingMigrations } from './migrator-guard';

// `pnpm db:status`: exits 1 when migration files are not applied to DATABASE_URL.
async function main() {
  const pending = await pendingMigrations();
  if (pending.length === 0) {
    console.log('✓ database is up to date with migrations');
    return;
  }
  console.error(`✗ ${pending.length} pending migration(s) not applied to this database:`);
  for (const f of pending) console.error(`  - ${f}`);
  console.error('Run: pnpm db:migrate');
  process.exit(1);
}

main().catch((e) => {
  console.error('✗ could not check migrations (is the database running and DATABASE_URL set?)');
  console.error(e instanceof Error ? e.message : e);
  process.exit(2);
});
