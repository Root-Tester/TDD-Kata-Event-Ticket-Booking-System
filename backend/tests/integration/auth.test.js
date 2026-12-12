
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
  confirmPassword: 'Password123',
  contactNumber: '9876543210',
  termsAccepted: true,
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


test('should log in a registered user with valid credentials', async () => {
  await request(app)
    .post('/api/auth/register')
    .send(validUser);

  const response = await request(app)
    .post('/api/auth/login')
    .send({
      email: validUser.email,
      password: validUser.password,
    });

  assert.equal(response.status, 200);
  assert.equal(typeof response.body.token, 'string');
  assert.ok(response.body.token.length > 0);
  assert.equal(response.body.user.email, validUser.email);
  assert.equal(response.body.user.password, undefined);
  assert.equal(response.body.user.password_hash, undefined);
});

test('should reject login with an incorrect password', async () => {
  await request(app)
    .post('/api/auth/register')
    .send(validUser);

  const response = await request(app)
    .post('/api/auth/login')
    .send({
      email: validUser.email,
      password: 'WrongPassword123',
    });

  assert.equal(response.status, 401);
  assert.equal(response.body.message, 'Invalid email or password');
});

test('should reject login for an unregistered email', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'unknown@example.com',
      password: 'Password123',
    });

  assert.equal(response.status, 401);
  assert.equal(response.body.message, 'Invalid email or password');
});

test('should reject login with an invalid email format', async () => {
  const response = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'invalid-email',
      password: 'Password123',
    });

  assert.equal(response.status, 400);
});