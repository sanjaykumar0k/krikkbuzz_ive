import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import { env } from './env.js';

interface EmbeddedPgHandle {
  stop: () => Promise<void>;
}

function isLocalhostUrl(urlStr: string): { host: string; port: number; database: string; user: string; password: string } | null {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1' && host !== '::1') {
      return null;
    }
    const port = parsed.port ? Number(parsed.port) : 5432;
    const database = parsed.pathname.replace(/^\//, '') || 'krikbuzz_live';
    const user = decodeURIComponent(parsed.username || 'postgres');
    const password = decodeURIComponent(parsed.password || 'postgres');
    return { host, port, database, user, password };
  } catch {
    return null;
  }
}

function isPortReachable(host: string, port: number, timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const done = (ok: boolean) => {
      if (!settled) {
        settled = true;
        socket.destroy();
        resolve(ok);
      }
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

/**
 * In development, if DATABASE_URL targets localhost and PostgreSQL is not yet
 * listening, automatically launch the local embedded-postgres instance.
 * Never runs in production.
 */
export async function ensureLocalDatabaseIfNeeded(): Promise<EmbeddedPgHandle | null> {
  if (env.NODE_ENV !== 'development') {
    return null;
  }

  const target = isLocalhostUrl(env.DATABASE_URL);
  if (!target) {
    return null;
  }

  if (await isPortReachable(target.host, target.port)) {
    return null;
  }

  try {
    const mod = await import('embedded-postgres');
    const EmbeddedPostgres = mod.default;
    const dataDir = path.resolve(process.cwd(), '.pgdata');
    const alreadyInitialized = fs.existsSync(path.join(dataDir, 'PG_VERSION'));

    const pg = new EmbeddedPostgres({
      databaseDir: dataDir,
      user: target.user,
      password: target.password,
      port: target.port,
      persistent: true,
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
    });

    if (!alreadyInitialized) {
      console.log(`Initialising embedded PostgreSQL data directory at ${dataDir}...`);
      await pg.initialise();
    }

    // Remove a stale postmaster.pid left after an abrupt exit when the port is confirmed free.
    const stalePidPath = path.join(dataDir, 'postmaster.pid');
    if (fs.existsSync(stalePidPath)) {
      try {
        fs.unlinkSync(stalePidPath);
        console.log('Removed stale PostgreSQL postmaster.pid lockfile.');
      } catch (err) {
        console.warn('Could not remove stale postmaster.pid:', err instanceof Error ? err.message : err);
      }
    }

    console.log(`Starting embedded PostgreSQL on ${target.host}:${target.port}...`);
    await pg.start();

    if (!alreadyInitialized) {
      try {
        await pg.createDatabase(target.database);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('already exists')) {
          console.warn(`Note while ensuring database '${target.database}': ${msg}`);
        }
      }
    }

    return {
      stop: async () => {
        try {
          await pg.stop();
        } catch (err) {
          console.warn('Warning stopping embedded PostgreSQL:', err);
        }
      },
    };
  } catch (err) {
    console.warn('Could not auto-start embedded PostgreSQL:', err instanceof Error ? err.message : err);
    return null;
  }
}

