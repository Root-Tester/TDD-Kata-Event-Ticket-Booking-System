import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {
  createRefreshTokensTable,
  createUsersTable,
} from '../../src/database/schema.js';
import {
  generateRefreshToken,
  hashRefreshToken,
} from '../../src/modules/auth/refresh-token.utils.js';
import * as refreshTokenService from '../../src/modules/auth/refresh-token.service.js';
import { createRefreshTokenSession } from '../../src/modules/auth/refresh-token.service.js';

const HEX_64_REGEX = /^[0-9a-f]{64}$/;

let db;

const getRotateRefreshTokenSession = () => {
  assert.equal(
    typeof refreshTokenService.rotateRefreshTokenSession,
    'function',
    'rotateRefreshTokenSession(refreshToken, database) must be exported'
  );

  return refreshTokenService.rotateRefreshTokenSession;
};

const createUser = ({
  name = 'Rotation User',
  email = 'rotation-user@example.com',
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

test('rotates a valid refresh token successfully', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);

  const rotatedSession = await rotateRefreshTokenSession(
    initialSession.refreshToken,
    db
  );

  assert.ok(rotatedSession);
  assert.equal(typeof rotatedSession.refreshToken, 'string');
  assert.equal(typeof rotatedSession.expiresAt, 'string');
  assert.notEqual(rotatedSession.refreshToken, initialSession.refreshToken);

  const records = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ? ORDER BY id ASC'
  ).all(userId);
  assert.equal(records.length, 2);
});

test('marks the old refresh token as used after rotation', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);
  const oldHash = hashRefreshToken(initialSession.refreshToken);

  await rotateRefreshTokenSession(initialSession.refreshToken, db);

  const oldRecord = db.prepare(
    'SELECT used_at, revoked_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(oldHash);

  assert.ok(oldRecord);
  assert.equal(typeof oldRecord.used_at, 'string');
  assert.ok(oldRecord.used_at.trim().length > 0);
  assert.ok(Number.isFinite(Date.parse(oldRecord.used_at)));
  assert.equal(oldRecord.revoked_at, null);
});

test('generates a new opaque refresh token and stores only its SHA-256 hash', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);

  const rotatedSession = await rotateRefreshTokenSession(
    initialSession.refreshToken,
    db
  );

  assert.equal(rotatedSession.refreshToken.length, 64);
  assert.match(rotatedSession.refreshToken, HEX_64_REGEX);

  const expectedNewHash = hashRefreshToken(rotatedSession.refreshToken);
  const newRecord = db.prepare(
    'SELECT * FROM refresh_tokens WHERE token_hash = ?'
  ).get(expectedNewHash);

  assert.ok(newRecord);
  assert.equal(newRecord.token_hash, expectedNewHash);
  assert.notEqual(newRecord.token_hash, rotatedSession.refreshToken);
  assert.equal(
    Object.values(newRecord).includes(rotatedSession.refreshToken),
    false
  );
  assert.equal(newRecord.used_at, null);
  assert.equal(newRecord.revoked_at, null);
});

test('associates the rotated token with the same user and token family', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);
  const oldHash = hashRefreshToken(initialSession.refreshToken);

  const rotatedSession = await rotateRefreshTokenSession(
    initialSession.refreshToken,
    db
  );

  const oldRecord = db.prepare(
    'SELECT user_id, family_id FROM refresh_tokens WHERE token_hash = ?'
  ).get(oldHash);
  const newRecord = db.prepare(
    'SELECT user_id, family_id FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(rotatedSession.refreshToken));

  assert.ok(oldRecord);
  assert.ok(newRecord);
  assert.equal(newRecord.user_id, userId);
  assert.equal(newRecord.user_id, oldRecord.user_id);
  assert.equal(newRecord.family_id, oldRecord.family_id);
});

test('preserves the original session absolute expiry on the rotated refresh token', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);
  const originalRecord = db.prepare(
    'SELECT expires_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(initialSession.refreshToken));

  assert.ok(originalRecord);

  // Advance clock past the creation millisecond so a sliding expiry cannot pass by coincidence.
  await new Promise((resolve) => setTimeout(resolve, 5));

  const rotatedSession = await rotateRefreshTokenSession(
    initialSession.refreshToken,
    db
  );

  const newRecord = db.prepare(
    'SELECT expires_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(rotatedSession.refreshToken));

  assert.ok(newRecord);
  assert.equal(newRecord.expires_at, originalRecord.expires_at);
  assert.equal(rotatedSession.expiresAt, originalRecord.expires_at);
});

test('rejects an expired refresh token', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);
  const tokenHash = hashRefreshToken(initialSession.refreshToken);
  const pastExpiry = new Date(Date.now() - 60 * 1000).toISOString();

  db.prepare(`
    UPDATE refresh_tokens
    SET expires_at = ?
    WHERE token_hash = ?
  `).run(pastExpiry, tokenHash);

  await assert.rejects(
    async () => rotateRefreshTokenSession(initialSession.refreshToken, db),
    (error) => error instanceof Error
  );

  const records = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ?'
  ).all(userId);
  assert.equal(records.length, 1);
  assert.equal(records[0].used_at, null);
  assert.equal(records[0].revoked_at, null);
});

test('rejects a revoked refresh token', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);
  const tokenHash = hashRefreshToken(initialSession.refreshToken);
  const revokedAt = new Date().toISOString();

  db.prepare(`
    UPDATE refresh_tokens
    SET revoked_at = ?
    WHERE token_hash = ?
  `).run(revokedAt, tokenHash);

  await assert.rejects(
    async () => rotateRefreshTokenSession(initialSession.refreshToken, db),
    (error) => error instanceof Error
  );

  const records = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ?'
  ).all(userId);
  assert.equal(records.length, 1);
  assert.equal(records[0].used_at, null);
  assert.equal(records[0].revoked_at, revokedAt);
});

test('revokes the entire token family when an already-rotated token is reused', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);
  const unrelatedSession = await createRefreshTokenSession(userId, db);

  const rotatedSession = await rotateRefreshTokenSession(
    initialSession.refreshToken,
    db
  );

  const initialRecordBeforeReuse = db.prepare(
    'SELECT family_id, used_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(initialSession.refreshToken));
  const compromisedFamily = initialRecordBeforeReuse.family_id;

  const unrelatedFamily = db.prepare(
    'SELECT family_id FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(unrelatedSession.refreshToken)).family_id;

  await assert.rejects(
    async () => rotateRefreshTokenSession(initialSession.refreshToken, db),
    (error) => error instanceof Error
  );

  const compromisedFamilyRecords = db.prepare(
    'SELECT * FROM refresh_tokens WHERE family_id = ? ORDER BY id ASC'
  ).all(compromisedFamily);
  assert.equal(compromisedFamilyRecords.length, 2);

  for (const record of compromisedFamilyRecords) {
    assert.equal(typeof record.revoked_at, 'string');
    assert.ok(record.revoked_at.trim().length > 0);
  }

  const originalRecord = compromisedFamilyRecords.find(
    (record) => record.token_hash === hashRefreshToken(initialSession.refreshToken)
  );
  assert.ok(originalRecord);
  assert.equal(typeof originalRecord.used_at, 'string');
  assert.ok(originalRecord.used_at.trim().length > 0);
  assert.equal(originalRecord.used_at, initialRecordBeforeReuse.used_at);

  const rotatedRecord = compromisedFamilyRecords.find(
    (record) => record.token_hash === hashRefreshToken(rotatedSession.refreshToken)
  );
  assert.ok(rotatedRecord);
  assert.equal(rotatedRecord.used_at, null);

  const unrelatedRecord = db.prepare(
    'SELECT revoked_at FROM refresh_tokens WHERE family_id = ?'
  ).get(unrelatedFamily);
  assert.equal(unrelatedRecord.revoked_at, null);
});

test('rejects a refresh token that does not exist', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const existingSession = await createRefreshTokenSession(userId, db);
  const unknownToken = generateRefreshToken();

  await assert.rejects(
    async () => rotateRefreshTokenSession(unknownToken, db),
    (error) => error instanceof Error
  );

  const records = db.prepare('SELECT * FROM refresh_tokens').all();
  assert.equal(records.length, 1);
  assert.equal(records[0].token_hash, hashRefreshToken(existingSession.refreshToken));
  assert.equal(records[0].used_at, null);
  assert.equal(records[0].revoked_at, null);
});

test('rolls back marking the old token as used if inserting the rotated token fails', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);

  db.exec(`
    CREATE TRIGGER fail_refresh_token_insert
    BEFORE INSERT ON refresh_tokens
    BEGIN
      SELECT RAISE(ABORT, 'forced rotation insert failure');
    END;
  `);

  await assert.rejects(
    async () => rotateRefreshTokenSession(initialSession.refreshToken, db),
    (error) => error instanceof Error
  );

  const records = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ?'
  ).all(userId);
  assert.equal(records.length, 1);
  assert.equal(records[0].token_hash, hashRefreshToken(initialSession.refreshToken));
  assert.equal(records[0].used_at, null);
  assert.equal(records[0].revoked_at, null);
});

test('rolls back inserting the rotated token if updating the old token fails', async () => {
  const rotateRefreshTokenSession = getRotateRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);

  db.exec(`
    CREATE TRIGGER fail_refresh_token_update
    BEFORE UPDATE ON refresh_tokens
    BEGIN
      SELECT RAISE(ABORT, 'forced rotation update failure');
    END;
  `);

  await assert.rejects(
    async () => rotateRefreshTokenSession(initialSession.refreshToken, db),
    (error) => error instanceof Error
  );

  const records = db.prepare(
    'SELECT * FROM refresh_tokens WHERE user_id = ?'
  ).all(userId);
  assert.equal(records.length, 1);
  assert.equal(records[0].token_hash, hashRefreshToken(initialSession.refreshToken));
  assert.equal(records[0].used_at, null);
  assert.equal(records[0].revoked_at, null);
});
