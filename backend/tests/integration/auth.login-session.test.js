import { test, beforeEach, afterEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

import app from '../../src/app.js';
import db from '../../src/database/init.js';
import { hashRefreshToken } from '../../src/modules/auth/refresh-token.utils.js';

const HEX_64_REGEX = /^[0-9a-f]{64}$/;
const REFRESH_TOKEN_COOKIE_NAME = 'refresh_token';

const validUser = {
  name: 'Session Login User',
  email: 'login-session@example.com',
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

const registerValidUser = async (overrides = {}) => {
  const payload = { ...validUser, ...overrides };
  const response = await request(app)
    .post('/api/auth/register')
    .send(payload);

  assert.equal(response.status, 201);
  return response.body.user;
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

const getRefreshTokenCookie = (response) => {
  const setCookieHeaders = response.headers['set-cookie'];
  assert.ok(
    Array.isArray(setCookieHeaders) && setCookieHeaders.length > 0,
    'Login response must include a Set-Cookie header for the refresh token'
  );

  const parsedCookies = setCookieHeaders.map(parseSetCookie);
  const refreshCookie = parsedCookies.find(
    (cookie) => cookie.name === REFRESH_TOKEN_COOKIE_NAME
  );

  assert.ok(
    refreshCookie,
    `Set-Cookie must include a ${REFRESH_TOKEN_COOKIE_NAME} cookie`
  );
  assert.match(
    refreshCookie.value,
    HEX_64_REGEX,
    'refresh_token cookie value must be a 64-character lowercase hex string'
  );

  return refreshCookie;
};

beforeEach(() => {
  clearAuthTables();
});

afterEach(() => {
  clearAuthTables();
});

describe('POST /api/auth/login refresh-token session integration', () => {
  test('returns 200 with access token and user info on valid login without refresh token fields in JSON', async () => {
    const registeredUser = await registerValidUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: validUser.email,
        password: validUser.password,
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(typeof response.body.token, 'string');
    assert.ok(response.body.token.length > 0);
    assert.equal(response.body.user.id, registeredUser.id);
    assert.equal(response.body.user.email, validUser.email);
    assert.equal(response.body.user.name, validUser.name);
    assert.equal(response.body.user.role, 'customer');
    assert.equal(response.body.user.password, undefined);
    assert.equal(response.body.user.password_hash, undefined);
    assert.equal(response.body.refreshToken, undefined);
    assert.equal(response.body.refresh_token, undefined);
  });

  test('sets an HttpOnly SameSite=Lax refresh-token cookie scoped to /api/auth without exposing it in JSON', async () => {
    await registerValidUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: validUser.email,
        password: validUser.password,
      });

    assert.equal(response.status, 200);

    const refreshCookie = getRefreshTokenCookie(response);
    const normalizedAttributes = refreshCookie.attributes.map((attribute) =>
      attribute.toLowerCase()
    );

    assert.ok(
      normalizedAttributes.includes('httponly'),
      'Refresh-token cookie must be HttpOnly'
    );
    assert.ok(
      normalizedAttributes.includes('samesite=lax'),
      'Refresh-token cookie must use SameSite=Lax'
    );
    assert.ok(
      refreshCookie.attributes.some(
        (attribute) => attribute.toLowerCase() === 'path=/api/auth'
      ),
      'Refresh-token cookie path must be /api/auth'
    );
    assert.equal(
      JSON.stringify(response.body).includes(refreshCookie.value),
      false,
      'Refresh token must never be exposed in the JSON response body'
    );
  });

  test('creates a refresh-token session record in SQLite on successful login', async () => {
    const registeredUser = await registerValidUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: validUser.email,
        password: validUser.password,
      });

    assert.equal(response.status, 200);

    const records = db.prepare(
      'SELECT * FROM refresh_tokens WHERE user_id = ?'
    ).all(registeredUser.id);

    assert.equal(
      records.length,
      1,
      'Successful login must create exactly one refresh-token record'
    );
    assert.match(records[0].token_hash, HEX_64_REGEX);
    assert.equal(typeof records[0].family_id, 'string');
    assert.ok(records[0].family_id.trim().length > 0);
    assert.equal(typeof records[0].expires_at, 'string');
    assert.ok(Number.isFinite(Date.parse(records[0].expires_at)));
    assert.ok(Date.parse(records[0].expires_at) > Date.now());
    assert.equal(records[0].used_at, null);
    assert.equal(records[0].revoked_at, null);
  });

  test('hashes the refresh_token cookie value to the stored token_hash in SQLite', async () => {
    const registeredUser = await registerValidUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: validUser.email,
        password: validUser.password,
      });

    assert.equal(response.status, 200);

    const refreshCookie = getRefreshTokenCookie(response);
    const expectedTokenHash = hashRefreshToken(refreshCookie.value);

    const records = db.prepare(
      'SELECT * FROM refresh_tokens WHERE user_id = ?'
    ).all(registeredUser.id);

    assert.equal(records.length, 1);
    assert.equal(records[0].token_hash, expectedTokenHash);
    assert.notEqual(records[0].token_hash, refreshCookie.value);
    assert.equal(
      Object.values(records[0]).includes(refreshCookie.value),
      false
    );
  });

  test('rejects incorrect password without setting a refresh cookie or creating a session', async () => {
    await registerValidUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: validUser.email,
        password: 'WrongPassword123',
      });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Invalid email or password');
    assert.equal(response.headers['set-cookie'], undefined);

    const records = db.prepare('SELECT * FROM refresh_tokens').all();
    assert.equal(records.length, 0);
  });

  test('rejects unregistered email without setting a refresh cookie or creating a session', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'unregistered@example.com',
        password: validUser.password,
      });

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Invalid email or password');
    assert.equal(response.headers['set-cookie'], undefined);

    const records = db.prepare('SELECT * FROM refresh_tokens').all();
    assert.equal(records.length, 0);
  });

  test('rejects invalid email format without setting a refresh cookie or creating a session', async () => {
    await registerValidUser();

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'invalid-email',
        password: validUser.password,
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.ok(response.body.errors);
    assert.equal(response.headers['set-cookie'], undefined);

    const records = db.prepare('SELECT * FROM refresh_tokens').all();
    assert.equal(records.length, 0);
  });

  test('rejects missing password or empty body without setting a refresh cookie or creating a session', async () => {
    await registerValidUser();

    const missingPasswordResponse = await request(app)
      .post('/api/auth/login')
      .send({
        email: validUser.email,
      });

    assert.equal(missingPasswordResponse.status, 400);
    assert.equal(missingPasswordResponse.body.success, false);
    assert.ok(missingPasswordResponse.body.errors);
    assert.equal(missingPasswordResponse.headers['set-cookie'], undefined);

    const emptyBodyResponse = await request(app)
      .post('/api/auth/login')
      .send({});

    assert.equal(emptyBodyResponse.status, 400);
    assert.equal(emptyBodyResponse.body.success, false);
    assert.ok(emptyBodyResponse.body.errors);
    assert.equal(emptyBodyResponse.headers['set-cookie'], undefined);

    const records = db.prepare('SELECT * FROM refresh_tokens').all();
    assert.equal(records.length, 0);
  });
});
