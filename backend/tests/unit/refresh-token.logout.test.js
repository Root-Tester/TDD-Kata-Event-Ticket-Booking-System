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
import {
  createRefreshTokenSession,
  rotateRefreshTokenSession,
} from '../../src/modules/auth/refresh-token.service.js';

let db;

const getRevokeRefreshTokenSession = () => {
  assert.equal(
    typeof refreshTokenService.revokeRefreshTokenSession,
    'function',
    'revokeRefreshTokenSession(refreshToken, database) must be exported'
  );

  return refreshTokenService.revokeRefreshTokenSession;
};

const createUser = ({
  name = 'Logout User',
  email = 'logout-user@example.com',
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

test('revokes a valid refresh token by marking its database record revoked', async () => {
  const revokeRefreshTokenSession = getRevokeRefreshTokenSession();
  const userId = createUser();
  const session = await createRefreshTokenSession(userId, db);
  const tokenHash = hashRefreshToken(session.refreshToken);

  await revokeRefreshTokenSession(session.refreshToken, db);

  const record = db.prepare(
    'SELECT * FROM refresh_tokens WHERE token_hash = ?'
  ).get(tokenHash);

  assert.ok(record);
  assert.equal(typeof record.revoked_at, 'string');
  assert.ok(record.revoked_at.trim().length > 0);
  assert.ok(Number.isFinite(Date.parse(record.revoked_at)));
  assert.equal(record.used_at, null);

  await assert.rejects(
    async () => rotateRefreshTokenSession(session.refreshToken, db),
    (error) => error instanceof Error
  );
});

test('does not expose or return the plaintext refresh token during revocation', async () => {
  const revokeRefreshTokenSession = getRevokeRefreshTokenSession();
  const userId = createUser();
  const session = await createRefreshTokenSession(userId, db);

  const result = await revokeRefreshTokenSession(session.refreshToken, db);

  assert.equal(result?.refreshToken, undefined);
  assert.equal(
    JSON.stringify(result ?? null).includes(session.refreshToken),
    false
  );

  const record = db.prepare(
    'SELECT * FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(session.refreshToken));
  assert.ok(record);
  assert.equal(
    Object.values(record).includes(session.refreshToken),
    false
  );
});

test('handles revoking an unknown refresh token safely', async () => {
  const revokeRefreshTokenSession = getRevokeRefreshTokenSession();
  const userId = createUser();
  const existingSession = await createRefreshTokenSession(userId, db);
  const unknownToken = generateRefreshToken();

  await assert.doesNotReject(async () => {
    await revokeRefreshTokenSession(unknownToken, db);
  });

  const records = db.prepare('SELECT * FROM refresh_tokens').all();
  assert.equal(records.length, 1);
  assert.equal(
    records[0].token_hash,
    hashRefreshToken(existingSession.refreshToken)
  );
  assert.equal(records[0].revoked_at, null);
  assert.equal(records[0].used_at, null);
});

test('handles revoking an already-revoked token safely and idempotently', async () => {
  const revokeRefreshTokenSession = getRevokeRefreshTokenSession();
  const userId = createUser();
  const session = await createRefreshTokenSession(userId, db);
  const tokenHash = hashRefreshToken(session.refreshToken);

  await revokeRefreshTokenSession(session.refreshToken, db);

  const firstRecord = db.prepare(
    'SELECT revoked_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(tokenHash);
  assert.ok(firstRecord);
  assert.equal(typeof firstRecord.revoked_at, 'string');
  assert.ok(firstRecord.revoked_at.trim().length > 0);

  await new Promise((resolve) => setTimeout(resolve, 5));

  await assert.doesNotReject(async () => {
    await revokeRefreshTokenSession(session.refreshToken, db);
  });

  const secondRecord = db.prepare(
    'SELECT * FROM refresh_tokens WHERE token_hash = ?'
  ).get(tokenHash);
  assert.ok(secondRecord);
  assert.equal(secondRecord.revoked_at, firstRecord.revoked_at);

  const allRecords = db.prepare('SELECT * FROM refresh_tokens').all();
  assert.equal(allRecords.length, 1);
});

test('does not revoke unrelated token families for the same user', async () => {
  const revokeRefreshTokenSession = getRevokeRefreshTokenSession();
  const userId = createUser();
  const targetSession = await createRefreshTokenSession(userId, db);
  const unrelatedSession = await createRefreshTokenSession(userId, db);

  await revokeRefreshTokenSession(targetSession.refreshToken, db);

  const targetRecord = db.prepare(
    'SELECT revoked_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(targetSession.refreshToken));
  const unrelatedRecord = db.prepare(
    'SELECT revoked_at, used_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(unrelatedSession.refreshToken));

  assert.equal(typeof targetRecord.revoked_at, 'string');
  assert.ok(targetRecord.revoked_at.trim().length > 0);
  assert.equal(unrelatedRecord.revoked_at, null);
  assert.equal(unrelatedRecord.used_at, null);
});

test('revokes the entire token family when revoking an already-rotated token', async () => {
  const revokeRefreshTokenSession = getRevokeRefreshTokenSession();
  const userId = createUser();
  const initialSession = await createRefreshTokenSession(userId, db);
  const unrelatedSession = await createRefreshTokenSession(userId, db);

  const rotatedSession = await rotateRefreshTokenSession(
    initialSession.refreshToken,
    db
  );

  const targetFamily = db.prepare(
    'SELECT family_id FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(initialSession.refreshToken)).family_id;

  await revokeRefreshTokenSession(initialSession.refreshToken, db);

  const familyRecords = db.prepare(
    'SELECT * FROM refresh_tokens WHERE family_id = ? ORDER BY id ASC'
  ).all(targetFamily);
  assert.equal(familyRecords.length, 2);

  for (const record of familyRecords) {
    assert.equal(typeof record.revoked_at, 'string');
    assert.ok(record.revoked_at.trim().length > 0);
  }

  const initialRecord = familyRecords.find(
    (record) => record.token_hash === hashRefreshToken(initialSession.refreshToken)
  );
  const rotatedRecord = familyRecords.find(
    (record) => record.token_hash === hashRefreshToken(rotatedSession.refreshToken)
  );
  assert.ok(initialRecord);
  assert.ok(rotatedRecord);
  assert.equal(typeof initialRecord.used_at, 'string');
  assert.ok(initialRecord.used_at.trim().length > 0);
  assert.equal(rotatedRecord.used_at, null);

  await assert.rejects(
    async () => rotateRefreshTokenSession(rotatedSession.refreshToken, db),
    (error) => error instanceof Error
  );

  const unrelatedRecord = db.prepare(
    'SELECT revoked_at FROM refresh_tokens WHERE token_hash = ?'
  ).get(hashRefreshToken(unrelatedSession.refreshToken));
  assert.equal(unrelatedRecord.revoked_at, null);
});

test('does not modify other users token families', async () => {
  const revokeRefreshTokenSession = getRevokeRefreshTokenSession();
  const userA = createUser({ email: 'user-a@example.com' });
  const userB = createUser({ email: 'user-b@example.com' });

  const userASession = await createRefreshTokenSession(userA, db);
  const userBSession = await createRefreshTokenSession(userB, db);

  await revokeRefreshTokenSession(userASession.refreshToken, db);

  const userARecord = db.prepare(
    'SELECT revoked_at FROM refresh_tokens WHERE user_id = ?'
  ).get(userA);
  const userBRecord = db.prepare(
    'SELECT revoked_at, used_at FROM refresh_tokens WHERE user_id = ?'
  ).get(userB);

  assert.equal(typeof userARecord.revoked_at, 'string');
  assert.ok(userARecord.revoked_at.trim().length > 0);
  assert.equal(userBRecord.revoked_at, null);
  assert.equal(userBRecord.used_at, null);
});
