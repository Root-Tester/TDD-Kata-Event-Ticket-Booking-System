
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';

import app from '../../src/app.js';
import db from '../../src/database/init.js';

beforeEach(() => {
  db.prepare('DELETE FROM users').run();
});

const validUser = {
  name: 'Tushar Kumar',
  email: 'tushar@example.com',
  password: 'Password123',
};

test('should register a user successfully', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send(validUser);

  assert.equal(response.status, 201);
  assert.equal(response.body.user.name, validUser.name);
  assert.equal(response.body.user.email, validUser.email);
  assert.equal(response.body.user.role, 'customer');
});

test('should trim and convert email addresses to lowercase', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      ...validUser,
      email: '  TUSHAR@EXAMPLE.COM  ',
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.user.email, 'tushar@example.com');

  const user = db.prepare(
    'SELECT email FROM users WHERE id = ?'
  ).get(response.body.user.id);

  assert.equal(user.email, 'tushar@example.com');
});

test('should reject an invalid email', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      ...validUser,
      email: 'invalid-email',
    });

  assert.equal(response.status, 400);
});

test('should reject a missing name', async () => {
  const { name, ...user } = validUser;

  const response = await request(app)
    .post('/api/auth/register')
    .send(user);

  assert.equal(response.status, 400);
});

test('should reject a password shorter than 8 characters', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      ...validUser,
      password: 'Pass123',
    });

  assert.equal(response.status, 400);
});

test('should reject duplicate email registration', async () => {
  await request(app)
    .post('/api/auth/register')
    .send(validUser);

  const response = await request(app)
    .post('/api/auth/register')
    .send(validUser);

  assert.equal(response.status, 409);
});

test('should store a hashed password instead of plaintext', async () => {
  await request(app)
    .post('/api/auth/register')
    .send(validUser);

  const user = db.prepare(
    'SELECT password_hash FROM users WHERE email = ?'
  ).get(validUser.email);

  assert.ok(user);
  assert.notEqual(user.password_hash, validUser.password);

  const passwordMatches = await bcrypt.compare(
    validUser.password,
    user.password_hash
  );

  assert.equal(passwordMatches, true);
});

test('should never expose the password or password hash in the response', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send(validUser);

  assert.equal(response.body.user?.password, undefined);
  assert.equal(response.body.user?.password_hash, undefined);
});
