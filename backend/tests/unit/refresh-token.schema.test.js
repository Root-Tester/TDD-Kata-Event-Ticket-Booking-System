import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import * as databaseSchema from '../../src/database/schema.js';
import { createUsersTable } from '../../src/database/schema.js';

let db;

const createRefreshTokensTable = () => {
  assert.equal(
    typeof databaseSchema.createRefreshTokensTable,
    'function',
    'createRefreshTokensTable(db) must be exported'
  );
  databaseSchema.createRefreshTokensTable(db);
};

const createUser = ({
  name = 'Token User',
  email = 'token-user@example.com',
  passwordHash = 'hashed_password',
} = {}) => {
  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash)
    VALUES (?, ?, ?)
  `).run(name, email, passwordHash);

  return Number(result.lastInsertRowid);
};

const insertRefreshToken = (overrides = {}) => {
  const userId =
    'userId' in overrides ? overrides.userId : createUser();

  return db.prepare(`
    INSERT INTO refresh_tokens (
      user_id,
      family_id,
      token_hash,
      expires_at
    )
    VALUES (?, ?, ?, ?)
  `).run(
    userId,
    'familyId' in overrides ? overrides.familyId : 'family-uuid-1',
    'tokenHash' in overrides ? overrides.tokenHash : 'sha256-token-hash-1',
    'expiresAt' in overrides ? overrides.expiresAt : '2099-12-31T23:59:59.000Z'
  );
};

beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  createUsersTable(db);
});

afterEach(() => {
  db.close();
});

test('should export createRefreshTokensTable from schema', () => {
  assert.equal(typeof databaseSchema.createRefreshTokensTable, 'function');
});

test('should create the refresh_tokens table', () => {
  createRefreshTokensTable();

  const result = db.prepare(`
    SELECT name FROM sqlite_master
    WHERE type = 'table' AND name = 'refresh_tokens'
  `).get();

  assert.ok(result);
});

test('should contain all expected refresh_tokens columns', () => {
  createRefreshTokensTable();

  const columns = db.prepare('PRAGMA table_info(refresh_tokens)').all();
  const columnNames = columns.map((column) => column.name);

  assert.deepEqual(columnNames, [
    'id',
    'user_id',
    'family_id',
    'token_hash',
    'expires_at',
    'created_at',
    'used_at',
    'revoked_at',
  ]);

  const idColumn = columns.find((column) => column.name === 'id');
  assert.equal(idColumn.pk, 1);
  assert.equal(idColumn.type.toUpperCase(), 'INTEGER');
});

test('should insert a valid refresh-token record', () => {
  createRefreshTokensTable();
  const userId = createUser();

  const result = insertRefreshToken({
    userId,
    familyId: 'family-abc',
    tokenHash: 'sha256-valid-token-hash',
    expiresAt: '2099-12-31T23:59:59.000Z',
  });

  const record = db.prepare(
    'SELECT * FROM refresh_tokens WHERE id = ?'
  ).get(result.lastInsertRowid);

  assert.ok(record);
  assert.equal(record.user_id, userId);
  assert.equal(record.family_id, 'family-abc');
  assert.equal(record.token_hash, 'sha256-valid-token-hash');
  assert.equal(record.expires_at, '2099-12-31T23:59:59.000Z');
});

test('should generate created_at automatically', () => {
  createRefreshTokensTable();
  const result = insertRefreshToken();

  const record = db.prepare(
    'SELECT created_at FROM refresh_tokens WHERE id = ?'
  ).get(result.lastInsertRowid);

  assert.equal(typeof record.created_at, 'string');
  assert.ok(record.created_at.length > 0);
});

test('should default used_at and revoked_at to NULL', () => {
  createRefreshTokensTable();
  const result = insertRefreshToken();

  const record = db.prepare(
    'SELECT used_at, revoked_at FROM refresh_tokens WHERE id = ?'
  ).get(result.lastInsertRowid);

  assert.equal(record.used_at, null);
  assert.equal(record.revoked_at, null);
});

test('should reject a refresh-token referencing a nonexistent user', () => {
  createRefreshTokensTable();

  assert.throws(() => {
    insertRefreshToken({ userId: 999999 });
  });
});

test('should reject duplicate token_hash values', () => {
  createRefreshTokensTable();
  const userId = createUser();

  insertRefreshToken({
    userId,
    familyId: 'family-1',
    tokenHash: 'sha256-duplicate-hash',
  });

  assert.throws(() => {
    insertRefreshToken({
      userId,
      familyId: 'family-2',
      tokenHash: 'sha256-duplicate-hash',
    });
  });
});

test('should reject missing required values', () => {
  createRefreshTokensTable();
  const userId = createUser();

  assert.throws(() => {
    insertRefreshToken({ userId: null });
  });

  assert.throws(() => {
    insertRefreshToken({ userId, familyId: null, tokenHash: 'hash-missing-family' });
  });

  assert.throws(() => {
    insertRefreshToken({ userId, tokenHash: null });
  });

  assert.throws(() => {
    insertRefreshToken({
      userId,
      tokenHash: 'hash-missing-expiry',
      expiresAt: null,
    });
  });
});

test('should reject empty family_id and token_hash values', () => {
  createRefreshTokensTable();
  const userId = createUser();

  assert.throws(() => {
    insertRefreshToken({
      userId,
      familyId: '',
      tokenHash: 'sha256-non-empty-hash',
    });
  });

  assert.throws(() => {
    insertRefreshToken({
      userId,
      familyId: '   ',
      tokenHash: 'sha256-non-empty-hash',
    });
  });

  assert.throws(() => {
    insertRefreshToken({
      userId,
      familyId: 'non-empty-family',
      tokenHash: '',
    });
  });

  assert.throws(() => {
    insertRefreshToken({
      userId,
      familyId: 'non-empty-family',
      tokenHash: '   ',
    });
  });
});

test('should cascade delete refresh-token records when a user is deleted', () => {
  createRefreshTokensTable();
  const userId = createUser({ email: 'deleted-user@example.com' });
  const otherUserId = createUser({ email: 'remaining-user@example.com' });

  insertRefreshToken({
    userId,
    familyId: 'family-deleted-user',
    tokenHash: 'sha256-deleted-user-token-1',
  });
  insertRefreshToken({
    userId,
    familyId: 'family-deleted-user',
    tokenHash: 'sha256-deleted-user-token-2',
  });
  insertRefreshToken({
    userId: otherUserId,
    familyId: 'family-other-user',
    tokenHash: 'sha256-other-user-token',
  });

  db.prepare('DELETE FROM users WHERE id = ?').run(userId);

  const deletedUserTokens = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ?'
  ).all(userId);
  const otherUserTokens = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ?'
  ).all(otherUserId);

  assert.equal(deletedUserTokens.length, 0);
  assert.equal(otherUserTokens.length, 1);
});

test('should not fail when createRefreshTokensTable is called more than once', () => {
  createRefreshTokensTable();
  const userId = createUser();
  insertRefreshToken({ userId });

  assert.doesNotThrow(() => {
    createRefreshTokensTable();
  });

  const records = db.prepare('SELECT * FROM refresh_tokens').all();
  assert.equal(records.length, 1);
});
