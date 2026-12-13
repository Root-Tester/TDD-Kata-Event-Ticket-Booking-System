
import path from 'node:path';
import fs from 'node:fs';

const remoteDatabases = new WeakSet();

export const isRemoteDatabase = (database) =>
  database !== null &&
  typeof database === 'object' &&
  remoteDatabases.has(database);

export const markRemoteDatabase = (database) => {
  remoteDatabases.add(database);
  return database;
};

const remoteUrl = process.env.TURSO_DATABASE_URL;
const remoteToken = process.env.TURSO_AUTH_TOKEN;

if (process.env.NODE_ENV !== 'test' && Boolean(remoteUrl) !== Boolean(remoteToken)) {
  throw new Error('Both TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are required');
}

if (process.env.VERCEL && !remoteUrl) {
  throw new Error('Turso credentials are required when running on Vercel');
}

let db;
const useRemoteDatabase =
  process.env.NODE_ENV !== 'test' && Boolean(remoteUrl && remoteToken);

if (useRemoteDatabase) {
  const { createClient } = await import('@tursodatabase/serverless/compat');
  const client = createClient({ url: remoteUrl, authToken: remoteToken });
  db = markRemoteDatabase(client);
} else {
  const { default: Database } = await import('better-sqlite3');
  const projectRoot = process.cwd();

  const databaseDirectory = path.join(projectRoot, '.data');

  if (!fs.existsSync(databaseDirectory)) {
    fs.mkdirSync(databaseDirectory, { recursive: true });
  }

  const databaseFile =
    process.env.NODE_ENV === 'test'
      ? path.join(databaseDirectory, 'test.sqlite')
      : path.join(databaseDirectory, 'development.sqlite');

  db = new Database(databaseFile);

  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
}

export default db;
