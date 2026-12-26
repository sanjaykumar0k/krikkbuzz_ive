import * as path from 'node:path';
import * as fs from 'node:fs';
import { execSync } from 'node:child_process';
import EmbeddedPostgres from 'embedded-postgres';

const DATA_DIR = path.resolve(process.cwd(), '.pgdata');
const PORT = 5432;
const DATABASE = 'krikbuzz_live';

function run(cmd: string) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', env: process.env });
}

async function main() {
  const alreadyInitialized = fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'));

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'postgres',
    password: 'postgres',
    port: PORT,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  });

  if (!alreadyInitialized) {
    console.log('Initialising embedded PostgreSQL...');
    await pg.initialise();
  }

  console.log(`Starting embedded PostgreSQL on 127.0.0.1:${PORT}...`);
  await pg.start();

  let failed = false;
  try {
    if (!alreadyInitialized) {
      try {
        await pg.createDatabase(DATABASE);
        console.log(`Created database '${DATABASE}'.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('already exists')) {
          console.warn(`createDatabase warning: ${msg}`);
        }
      }
    }

    const migrationsDir = path.resolve(process.cwd(), 'prisma', 'migrations');
    const hasMigrations =
      fs.existsSync(migrationsDir) &&
      fs.readdirSync(migrationsDir).some((entry) => entry !== 'migration_lock.toml');

    if (hasMigrations) {
      run('npx.cmd prisma migrate deploy');
    } else {
      run('npx.cmd prisma migrate dev --name init --skip-seed');
    }

    run('npx.cmd tsx prisma/seed.ts');
    run('npx.cmd vitest run');

    console.log('\nAutomated database + migration + seed + API + WebSocket verification succeeded!');
  } catch (err) {
    failed = true;
    console.error('Verification error:', err);
  } finally {
    console.log('Stopping embedded PostgreSQL...');
    try {
      await pg.stop();
    } catch (stopErr) {
      console.warn('pg.stop warning:', stopErr);
    }
    process.exit(failed ? 1 : 0);
  }
}

main().catch((err) => {
  console.error('Phase 1 verification failed:', err);
  process.exit(1);
});

