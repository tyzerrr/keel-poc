import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const action = process.argv[2] ?? 'up';
const databaseUrl = process.env.DATABASE_URL ?? 'postgresql://keel:keel@127.0.0.1:5439/poc_invoice';
const gitEntryPath = resolve(import.meta.dirname, '..', '..', '.git');
const isLinkedWorktree = existsSync(gitEntryPath) && statSync(gitEntryPath).isFile();

const runCommand = (cmd, args) => {
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  if (res.error !== undefined) {
    console.error(`Failed to spawn ${cmd}: ${res.error.message}`);
    process.exit(1);
  }
  if (res.signal !== null) {
    console.error(`Command ${cmd} terminated by signal ${res.signal}`);
    process.exit(1);
  }
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
};

if (action === 'up') {
  runCommand('docker', ['compose', 'up', '-d', '--wait']);
  runCommand('pnpm', ['--filter', '@poc/api', 'run', 'db:push']);
} else if (action === 'down') {
  if (isLinkedWorktree && process.env.KEEL_ALLOW_WORKTREE_DOWN !== '1') {
    console.error(
      'Refusing to run qa:down (docker compose down -v) from a linked worktree because compose project "keel-poc" is shared across worktrees. Run from the main checkout or set KEEL_ALLOW_WORKTREE_DOWN=1.',
    );
    process.exit(1);
  }
  runCommand('docker', ['compose', 'down', '-v']);
} else if (action === 'reset') {
  runCommand('docker', ['compose', 'up', '-d', '--wait']);
  runCommand('pnpm', ['--filter', '@poc/api', 'run', 'db:push']);
  runCommand('pnpm', ['--filter', '@poc/api', 'run', 'db:seed']);
} else {
  console.error(`Unknown qa-env action: ${action}. Use up | down | reset.`);
  process.exit(1);
}
