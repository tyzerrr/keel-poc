import { spawnSync } from 'node:child_process';

const action = process.argv[2] ?? 'up';
const databaseUrl = process.env.DATABASE_URL ?? 'postgresql://keel:keel@127.0.0.1:5439/poc_invoice';

function run(cmd, args, extraEnv = {}) {
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl, ...extraEnv },
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

if (action === 'up') {
  run('docker', ['compose', 'up', '-d', '--wait']);
  run('pnpm', ['--filter', '@poc/api', 'run', 'db:push']);
} else if (action === 'down') {
  run('docker', ['compose', 'down', '-v']);
} else if (action === 'reset') {
  run('docker', ['compose', 'up', '-d', '--wait']);
  run('pnpm', ['--filter', '@poc/api', 'run', 'db:push']);
  run('pnpm', ['--filter', '@poc/api', 'run', 'db:seed']);
} else {
  console.error(`Unknown qa-env action: ${action}. Use up | down | reset.`);
  process.exit(1);
}
