
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { createUsersTable } from '../../src/database/schema.js';

let db;

beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  createUsersTable(db);
});

afterEach(() => {
  db.close();
});

test('should create the users table', () => {
  const result = db.prepare(`
    SELECT name FROM sqlite_master
    WHERE type = 'table' AND name = 'users'
  `).get();

  assert.ok(result);
});

test('should store a user with customer role by default', () => {
  db.prepare(`
    INSERT INTO users (name, email, password_hash)
    VALUES (?, ?, ?)
  `).run('Tushar Kumar', 'tushar@example.com', 'hashed_password');

  const user = db.prepare(
    'SELECT * FROM users WHERE email = ?'
  ).get('tushar@example.com');

  assert.equal(user.role, 'customer');
});

test('should reject duplicate email addresses regardless of case', () => {
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash)
    VALUES (?, ?, ?)
  `);

  insertUser.run('Tushar', 'tushar@example.com', 'hash1');

  assert.throws(() => {
    insertUser.run('Another User', 'TUSHAR@example.com', 'hash2');
  });
});

test('should reject an invalid user role', () => {
  assert.throws(() => {
    db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `).run('Tushar', 'tushar@example.com', 'hash', 'superadmin');
  });
});