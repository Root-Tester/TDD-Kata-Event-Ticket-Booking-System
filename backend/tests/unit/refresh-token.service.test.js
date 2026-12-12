import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {
  createRefreshTokensTable,
  createUsersTable,
} from '../../src/database/schema.js';
import { hashRefreshToken } from '../../src/modules/auth/refresh-token.utils.js';
import { createRefreshTokenSession } from '../../src/modules/auth/refresh-token.service.js';

const HEX_64_REGEX = /^[0-9a-f]{64}$/;
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

let db;

const createUser = ({
  name = 'Session User',
  email = 'session-user@example.com',
  passwordHash = 'hashed_password',
} = {}) => {
  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash)
    VALUES (?, ?, ?)
  `).run(name, email, passwordHash);

  return Number(result.lastInsertRowid);
};

beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  createUsersTable(db);
  createRefreshTokensTable(db);
});

afterEach(() => {
  db.close();
});

test('creates a refresh-token session for an existing user', async () => {
  const userId = createUser();

  const session = await createRefreshTokenSession(userId, db);

  assert.ok(session);
  assert.equal(typeof session.refreshToken, 'string');
  assert.equal(typeof session.expiresAt, 'string');

  const records = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ?'
  ).all(userId);
  assert.equal(records.length, 1);
});

test('returns a 64-character hex opaque refresh token', async () => {
  const userId = createUser();

  const session = await createRefreshTokenSession(userId, db);

  assert.equal(session.refreshToken.length, 64);
  assert.match(session.refreshToken, HEX_64_REGEX);
});

test('associates the persisted refresh-token record with the user', async () => {
  const userId = createUser();

  const session = await createRefreshTokenSession(userId, db);
  const record = db.prepare(
    'SELECT * FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(session.refreshToken));

  assert.ok(record);
  assert.equal(record.user_id, userId);
});

test('stores the SHA-256 hash in SQLite instead of the plaintext refresh token', async () => {
  const userId = createUser();

  const session = await createRefreshTokenSession(userId, db);
  const expectedHash = hashRefreshToken(session.refreshToken);
  const record = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ?'
  ).get(userId);

  assert.ok(record);
  assert.equal(record.token_hash, expectedHash);
  assert.notEqual(record.token_hash, session.refreshToken);
  assert.equal(
    Object.values(record).includes(session.refreshToken),
    false
  );
});

test('stores a non-empty UUID family_id', async () => {
  const userId = createUser();

  await createRefreshTokenSession(userId, db);
  const record = db.prepare(
    'SELECT family_id FROM refresh_tokens WHERE user_id = ?'
  ).get(userId);

  assert.ok(record);
  assert.equal(typeof record.family_id, 'string');
  assert.ok(record.family_id.trim().length > 0);
  assert.match(record.family_id, UUID_V4_REGEX);
});

test('sets absolute expiry to exactly seven days after session creation', async () => {
  const userId = createUser();
  const beforeMs = Date.now();

  const session = await createRefreshTokenSession(userId, db);

  const afterMs = Date.now();
  const expiresMs = Date.parse(session.expiresAt);
  const record = db.prepare(
    'SELECT expires_at FROM refresh_tokens WHERE user_id = ?'
  ).get(userId);

  assert.ok(Number.isFinite(expiresMs));
  assert.ok(expiresMs >= beforeMs + SEVEN_DAYS_MS);
  assert.ok(expiresMs <= afterMs + SEVEN_DAYS_MS);
  assert.equal(record.expires_at, session.expiresAt);
});

test('defaults used_at and revoked_at to NULL for a new session', async () => {
  const userId = createUser();

  await createRefreshTokenSession(userId, db);
  const record = db.prepare(
    'SELECT used_at, revoked_at FROM refresh_tokens WHERE user_id = ?'
  ).get(userId);

  assert.ok(record);
  assert.equal(record.used_at, null);
  assert.equal(record.revoked_at, null);
});

test('rejects session creation for a nonexistent user via foreign-key constraint', async () => {
  await assert.rejects(
    async () => createRefreshTokenSession(999999, db),
    (error) => error?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY'
  );

  const records = db.prepare('SELECT * FROM refresh_tokens').all();
  assert.equal(records.length, 0);
});

test('assigns distinct refresh tokens and family IDs across multiple sessions', async () => {
  const userId = createUser();

  const firstSession = await createRefreshTokenSession(userId, db);
  const secondSession = await createRefreshTokenSession(userId, db);

  assert.notEqual(firstSession.refreshToken, secondSession.refreshToken);

  const firstRecord = db.prepare(
    'SELECT token_hash, family_id FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(firstSession.refreshToken));
  const secondRecord = db.prepare(
    'SELECT token_hash, family_id FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(secondSession.refreshToken));

  assert.ok(firstRecord);
  assert.ok(secondRecord);
  assert.notEqual(firstRecord.token_hash, secondRecord.token_hash);
  assert.notEqual(firstRecord.family_id, secondRecord.family_id);
});
