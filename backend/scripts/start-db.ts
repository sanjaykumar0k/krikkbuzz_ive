import * as path from 'node:path';
import * as fs from 'node:fs';
import EmbeddedPostgres from 'embedded-postgres';

const DATA_DIR = path.resolve(process.cwd(), '.pgdata');
const PORT = Number(process.env.PG_PORT || 5432);
const USER = process.env.PG_USER || 'postgres';
const PASSWORD = process.env.PG_PASSWORD || 'postgres';
const DATABASE = process.env.PG_DATABASE || 'krikbuzz_live';

async function main() {
  const alreadyInitialized = fs.existsSync(path.join(DATA_DIR, 'PG_VERSION'));

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
  });

  if (!alreadyInitialized) {
    console.log(`Initialising embedded PostgreSQL data directory at ${DATA_DIR}...`);
    await pg.initialise();
  }

  console.log(`Starting embedded PostgreSQL on 127.0.0.1:${PORT}...`);
  await pg.start();

  if (!alreadyInitialized) {
    try {
      await pg.createDatabase(DATABASE);
      console.log(`Created database '${DATABASE}'.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.toLowerCase().includes('already exists')) {
        console.warn(`Note while ensuring database '${DATABASE}': ${message}`);
      }
    }
  }

  console.log(`PostgreSQL is ready: postgresql://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${DATABASE}?schema=public`);
  console.log('Press Ctrl+C to stop.');

  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}. Stopping embedded PostgreSQL...`);
    try {
      await pg.stop();
    } catch (err) {
      console.error('Error stopping PostgreSQL:', err);
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error) => {
  console.error('Failed to start embedded PostgreSQL:', error);
  process.exit(1);
});

