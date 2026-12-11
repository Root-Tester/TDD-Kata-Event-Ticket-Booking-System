
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import db from '../../src/database/init.js';

const JWT_SECRET = process.env.JWT_SECRET;

import express from 'express';
import {
  authenticate,
  requireAdmin,
} from '../../src/middleware/auth.middleware.js';

const testApp = express();

testApp.get('/protected', authenticate, (req, res) => {
  res.status(200).json({ user: req.user });
});

testApp.post('/admin-only', authenticate, requireAdmin, (req, res) => {
  res.status(200).json({ message: 'Admin access granted' });
});

let customerToken;
let adminToken;
let customerId;
let adminId;

beforeEach(async () => {
  db.prepare('DELETE FROM users').run();

  const passwordHash = await bcrypt.hash('Password123', 4);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (?, ?, ?, ?)
  `);

  const customer = insertUser.run(
    'Customer',
    'customer@example.com',
    passwordHash,
    'customer'
  );

  const admin = insertUser.run(
    'Admin',
    'admin@example.com',
    passwordHash,
    'admin'
  );

  customerId = customer.lastInsertRowid;
  adminId = admin.lastInsertRowid;

  customerToken = jwt.sign(
    { id: customerId, role: 'customer' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  adminToken = jwt.sign(
    { id: adminId, role: 'admin' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
});

test('should reject a request without an authorization token', async () => {
  const response = await request(testApp).get('/protected');

  assert.equal(response.status, 401);
});

test('should reject a malformed JWT', async () => {
  const response = await request(testApp).get('/protected')
    .set('Authorization', 'Bearer invalid.token.value');

  assert.equal(response.status, 401);
});

test('should reject an expired JWT', async () => {
  const expiredToken = jwt.sign(
    { id: customerId, role: 'customer' },
    JWT_SECRET,
    { expiresIn: -1 }
  );

  const response = await request(testApp).get('/protected')
    .set('Authorization', `Bearer ${expiredToken}`);

  assert.equal(response.status, 401);
});

test('should reject a token for a user who no longer exists', async () => {
  const deletedUserToken = jwt.sign(
    { id: 999999, role: 'admin' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  const response = await request(testApp).get('/protected')
    .set('Authorization', `Bearer ${deletedUserToken}`);

  assert.equal(response.status, 401);
});

test('should use the current database role instead of the JWT role', async () => {
  db.prepare(`
    UPDATE users SET role = 'customer' WHERE id = ?
  `).run(adminId);

  const response = await request(testApp).post('/admin-only')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});

  assert.equal(response.status, 403);
});

test('should allow an authenticated customer to access a protected route', async () => {
  const response = await request(testApp)
    .get('/protected')
    .set('Authorization', `Bearer ${customerToken}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.user.role, 'customer');
});

test('should allow an authenticated admin to access an admin-only route', async () => {
  const response = await request(testApp)
    .post('/admin-only')
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.message, 'Admin access granted');
});
