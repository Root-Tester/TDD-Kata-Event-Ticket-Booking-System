import { test, beforeEach, afterEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

import app from '../../src/app.js';
import db from '../../src/database/init.js';
import { hashRefreshToken } from '../../src/modules/auth/refresh-token.utils.js';

const JWT_SECRET = process.env.JWT_SECRET;
const HEX_64_REGEX = /^[0-9a-f]{64}$/;
const REFRESH_TOKEN_COOKIE_NAME = 'refresh_token';

const validUser = {
  name: 'Lifecycle User',
  email: 'lifecycle@example.com',
  password: 'Password123',
  confirmPassword: 'Password123',
  contactNumber: '9876543210',
  termsAccepted: true,
};

const clearAuthTables = () => {
  db.prepare('DELETE FROM refresh_tokens').run();
  db.prepare('DELETE FROM bookings').run();
  db.prepare('DELETE FROM users').run();
};

const registerAndLogin = async (overrides = {}) => {
  const userPayload = { ...validUser, ...overrides };
  const registerRes = await request(app)
    .post('/api/auth/register')
    .send(userPayload);
  assert.equal(registerRes.status, 201);

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({
      email: userPayload.email,
      password: userPayload.password,
    });
  assert.equal(loginRes.status, 200);

  return {
    user: registerRes.body.user,
    accessToken: loginRes.body.token,
    setCookie: loginRes.headers['set-cookie'],
  };
};

const parseSetCookie = (header) => {
  const parts = header.split(';').map((part) => part.trim());
  const [nameValue, ...attributes] = parts;
  const separatorIndex = nameValue.indexOf('=');

  assert.ok(separatorIndex > 0, 'Set-Cookie header must include name=value');

  return {
    name: nameValue.slice(0, separatorIndex),
    value: decodeURIComponent(nameValue.slice(separatorIndex + 1)),
    attributes,
  };
};

const extractRefreshCookie = (response) => {
  const setCookieHeaders = response.headers['set-cookie'];
  assert.ok(
    Array.isArray(setCookieHeaders) && setCookieHeaders.length > 0,
    'Response must include Set-Cookie header'
  );

  const cookie = setCookieHeaders
    .map(parseSetCookie)
    .find((entry) => entry.name === REFRESH_TOKEN_COOKIE_NAME);

  assert.ok(cookie, `Set-Cookie must include ${REFRESH_TOKEN_COOKIE_NAME}`);
  return cookie;
};

const assertRefreshCookieAttributes = (cookie, { expectSecure = false } = {}) => {
  const normalized = cookie.attributes.map((attr) => attr.toLowerCase());

  assert.ok(normalized.includes('httponly'), 'Cookie must be HttpOnly');
  assert.ok(normalized.includes('samesite=lax'), 'Cookie must use SameSite=Lax');
  assert.ok(normalized.includes('path=/api/auth'), 'Cookie path must be /api/auth');
  assert.equal(
    normalized.some((attr) => attr.startsWith('domain=')),
    false,
    'Cookie must not specify a Domain attribute'
  );
  assert.equal(
    normalized.includes('secure'),
    expectSecure,
    expectSecure
      ? 'Cookie must be Secure in production'
      : 'Cookie must not be Secure outside production'
  );
};

beforeEach(() => {
  clearAuthTables();
});

afterEach(() => {
  clearAuthTables();
});

describe('POST /api/auth/refresh', () => {
  test('rotates a valid refresh_token cookie and returns a new access JWT, user info, and replacement cookie', async () => {
    const { user, setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });
    const initialHash = hashRefreshToken(initialCookie.value);
    const initialRecord = db.prepare(
      'SELECT * FROM refresh_tokens WHERE token_hash = ?'
    ).get(initialHash);

    await new Promise((resolve) => setTimeout(resolve, 10));

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

    assert.equal(refreshRes.status, 200);
    assert.equal(refreshRes.body.success, true);
    assert.equal(typeof refreshRes.body.token, 'string');
    assert.ok(refreshRes.body.token.length > 0);
    assert.deepEqual(refreshRes.body.user, {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      contact_number: user.contact_number,
      organisation_name: user.organisation_name,
      organisation_description: user.organisation_description,
      organisation_location: user.organisation_location,
      organisation_website: user.organisation_website,
      administrative_designation: user.administrative_designation,
      profile_image: user.profile_image,
      created_at: user.created_at,
    });
    assert.equal(refreshRes.body.refreshToken, undefined);
    assert.equal(refreshRes.body.refresh_token, undefined);

    const replacementCookie = extractRefreshCookie(refreshRes);
    assert.match(replacementCookie.value, HEX_64_REGEX);
    assert.notEqual(replacementCookie.value, initialCookie.value);
    assertRefreshCookieAttributes(replacementCookie, { expectSecure: false });
    assert.equal(
      JSON.stringify(refreshRes.body).includes(replacementCookie.value),
      false
    );

    const oldRecordAfter = db.prepare(
      'SELECT * FROM refresh_tokens WHERE token_hash = ?'
    ).get(initialHash);
    const newRecord = db.prepare(
      'SELECT * FROM refresh_tokens WHERE token_hash = ?'
    ).get(hashRefreshToken(replacementCookie.value));

    assert.ok(oldRecordAfter.used_at);
    assert.equal(oldRecordAfter.revoked_at, null);
    assert.ok(newRecord);
    assert.equal(newRecord.user_id, user.id);
    assert.equal(newRecord.family_id, initialRecord.family_id);
    assert.equal(newRecord.expires_at, initialRecord.expires_at);
    assert.equal(newRecord.used_at, null);
    assert.equal(newRecord.revoked_at, null);
  });

  test('sets Secure attribute on refresh_token cookie only in production', async () => {
    const { setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });
    const previousNodeEnv = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = 'production';
      const refreshRes = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

      assert.equal(refreshRes.status, 200);
      const replacementCookie = extractRefreshCookie(refreshRes);
      assertRefreshCookieAttributes(replacementCookie, { expectSecure: true });
    } finally {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });

  test('reflects the current database role in user info and newly issued access token', async () => {
    const { user, setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });

    db.prepare('UPDATE users SET role = ? WHERE id = ?').run('admin', user.id);

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

    assert.equal(refreshRes.status, 200);
    assert.equal(refreshRes.body.user.role, 'admin');

    const decoded = jwt.verify(refreshRes.body.token, JWT_SECRET);
    assert.equal(decoded.id, user.id);
    assert.equal(decoded.role, 'admin');
  });

  test('rejects missing refresh_token cookie with 401', async () => {
    const refreshRes = await request(app)
      .post('/api/auth/refresh');

    assert.equal(refreshRes.status, 401);
    assert.equal(refreshRes.body.success, false);
    assert.equal(refreshRes.headers['set-cookie'], undefined);
  });

  test('rejects unknown refresh_token cookie with 401', async () => {
    await registerAndLogin();

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=nonexistent-token-value`);

    assert.equal(refreshRes.status, 401);
    assert.equal(refreshRes.body.success, false);
  });

  test('rejects expired refresh_token cookie with 401 without modifying records', async () => {
    const { user, setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });
    const tokenHash = hashRefreshToken(initialCookie.value);

    db.prepare(
      'UPDATE refresh_tokens SET expires_at = ? WHERE token_hash = ?'
    ).run(new Date(Date.now() - 60_000).toISOString(), tokenHash);

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

    assert.equal(refreshRes.status, 401);
    assert.equal(refreshRes.body.success, false);

    const records = db.prepare(
      'SELECT * FROM refresh_tokens WHERE user_id = ?'
    ).all(user.id);
    assert.equal(records.length, 1);
    assert.equal(records[0].used_at, null);
    assert.equal(records[0].revoked_at, null);
  });

  test('rejects revoked refresh_token cookie with 401', async () => {
    const { setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });
    const tokenHash = hashRefreshToken(initialCookie.value);

    db.prepare(
      'UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?'
    ).run(new Date().toISOString(), tokenHash);

    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

    assert.equal(refreshRes.status, 401);
    assert.equal(refreshRes.body.success, false);
  });

  test('revokes the entire token family when an already-rotated refresh_token is replayed', async () => {
    const { user, setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });

    const firstRefresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);
    assert.equal(firstRefresh.status, 200);
    const rotatedCookie = extractRefreshCookie(firstRefresh);

    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

    assert.equal(replayRes.status, 401);
    assert.equal(replayRes.body.success, false);

    const familyRecords = db.prepare(
      'SELECT revoked_at FROM refresh_tokens WHERE user_id = ?'
    ).all(user.id);
    assert.equal(familyRecords.length, 2);
    for (const record of familyRecords) {
      assert.equal(typeof record.revoked_at, 'string');
      assert.ok(record.revoked_at.length > 0);
    }

    const followUpRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${rotatedCookie.value}`);
    assert.equal(followUpRes.status, 401);
  });

  test('rejects cross-origin POST /api/auth/refresh requests', async () => {
    const { setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });

    const crossOriginRes = await request(app)
      .post('/api/auth/refresh')
      .set('Origin', 'https://evil.example')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

    assert.equal(crossOriginRes.status, 403);
    assert.equal(crossOriginRes.body.success, false);

    const record = db.prepare(
      'SELECT used_at, revoked_at FROM refresh_tokens WHERE token_hash = ?'
    ).get(hashRefreshToken(initialCookie.value));
    assert.equal(record.used_at, null);
    assert.equal(record.revoked_at, null);
  });
});

describe('POST /api/auth/logout', () => {
  test('revokes the current refresh session, clears the cookie, and blocks subsequent refresh', async () => {
    const { setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.success, true);
    assert.equal(
      JSON.stringify(logoutRes.body).includes(initialCookie.value),
      false
    );

    const clearedCookie = extractRefreshCookie(logoutRes);
    assert.equal(clearedCookie.value, '');
    assertRefreshCookieAttributes(clearedCookie, { expectSecure: false });
    assert.ok(
      clearedCookie.attributes.some((attr) =>
        attr.toLowerCase().startsWith('expires=') || attr.toLowerCase() === 'max-age=0'
      ),
      'Cleared cookie must expire immediately'
    );

    const record = db.prepare(
      'SELECT revoked_at FROM refresh_tokens WHERE token_hash = ?'
    ).get(hashRefreshToken(initialCookie.value));
    assert.ok(record.revoked_at);

    const refreshAfterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);
    assert.equal(refreshAfterLogout.status, 401);
  });

  test('handles logout safely when refresh_token cookie is missing or unknown', async () => {
    const { setCookie } = await registerAndLogin();
    const existingCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });

    const missingCookieLogout = await request(app)
      .post('/api/auth/logout');
    assert.equal(missingCookieLogout.status, 200);
    assert.equal(missingCookieLogout.body.success, true);

    const unknownCookieLogout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=unknown-session-token`);
    assert.equal(unknownCookieLogout.status, 200);
    assert.equal(unknownCookieLogout.body.success, true);

    const existingRecord = db.prepare(
      'SELECT revoked_at FROM refresh_tokens WHERE token_hash = ?'
    ).get(hashRefreshToken(existingCookie.value));
    assert.equal(existingRecord.revoked_at, null);
  });

  test('rejects cross-origin POST /api/auth/logout requests', async () => {
    const { setCookie } = await registerAndLogin();
    const initialCookie = extractRefreshCookie({ headers: { 'set-cookie': setCookie } });

    const crossOriginRes = await request(app)
      .post('/api/auth/logout')
      .set('Origin', 'https://evil.example')
      .set('Cookie', `${REFRESH_TOKEN_COOKIE_NAME}=${initialCookie.value}`);

    assert.equal(crossOriginRes.status, 403);
    assert.equal(crossOriginRes.body.success, false);

    const record = db.prepare(
      'SELECT revoked_at FROM refresh_tokens WHERE token_hash = ?'
    ).get(hashRefreshToken(initialCookie.value));
    assert.equal(record.revoked_at, null);
  });
});

describe('GET /api/auth/me', () => {
  test('returns the authenticated user from the database without password hashes', async () => {
    const { user, accessToken } = await registerAndLogin();

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.success, true);
    assert.deepEqual(meRes.body.user, {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      contact_number: user.contact_number,
      organisation_name: user.organisation_name,
      organisation_description: user.organisation_description,
      organisation_location: user.organisation_location,
      organisation_website: user.organisation_website,
      administrative_designation: user.administrative_designation,
      profile_image: user.profile_image,
      created_at: user.created_at,
    });
    assert.equal(meRes.body.user.password, undefined);
    assert.equal(meRes.body.user.password_hash, undefined);
  });

  test('respects the current database role even when JWT carries an outdated role', async () => {
    const { user } = await registerAndLogin();
    const staleRoleToken = jwt.sign(
      { id: user.id, role: 'customer' },
      JWT_SECRET,
      { expiresIn: '10m' }
    );

    db.prepare('UPDATE users SET role = ? WHERE id = ?').run('admin', user.id);

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staleRoleToken}`);

    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.role, 'admin');
  });

  test('rejects missing, invalid, or expired Bearer access tokens', async () => {
    const { user } = await registerAndLogin();

    const missingRes = await request(app).get('/api/auth/me');
    assert.equal(missingRes.status, 401);

    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer malformed.jwt.token');
    assert.equal(invalidRes.status, 401);

    const expiredToken = jwt.sign(
      { id: user.id, role: user.role },
      JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    assert.equal(expiredRes.status, 401);
  });
});
