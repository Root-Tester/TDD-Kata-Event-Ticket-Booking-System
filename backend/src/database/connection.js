
import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';

const projectRoot = process.cwd();

const databaseDirectory = path.join(projectRoot, '.data');

if (!fs.existsSync(databaseDirectory)) {
  fs.mkdirSync(databaseDirectory, { recursive: true });
}

const databaseFile =
  process.env.NODE_ENV === 'test'
    ? path.join(databaseDirectory, 'test.sqlite')
    : path.join(databaseDirectory, 'development.sqlite');

const db = new Database(databaseFile);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export default db;
