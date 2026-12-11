
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {
   createUsersTable,
   createEventsTable,
 } from '../../src/database/schema.js';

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

test('should create the events table', () => {
  createEventsTable(db);

  const result = db.prepare(`
    SELECT name FROM sqlite_master
    WHERE type = 'table' AND name = 'events'
  `).get();

  assert.ok(result);
});

test('should store a valid event', () => {
  createEventsTable(db);

  db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'EVT-7K4M9Q2PXA',
    'Tech Conference',
    'Convention Center',
    'Technology',
    '2099-12-01T10:00:00Z',
    50000,
    100
  );

  const event = db.prepare(`
    SELECT * FROM events WHERE event_code = ?
  `).get('EVT-7K4M9Q2PXA');

  assert.equal(event.name, 'Tech Conference');
  assert.equal(event.ticket_price, 50000);
  assert.equal(event.available_seats, 100);
});

test('should reject duplicate event codes', () => {
  createEventsTable(db);

  const insertEvent = db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const event = [
    'EVT-7K4M9Q2PXA',
    'Tech Conference',
    'Convention Center',
    'Technology',
    '2099-12-01T10:00:00Z',
    50000,
    100
  ];

  insertEvent.run(...event);

  assert.throws(() => insertEvent.run(...event));
});

test('should reject a negative ticket price', () => {
  createEventsTable(db);

  assert.throws(() => {
    db.prepare(`
      INSERT INTO events (
        event_code, name, venue, category,
        date_time, ticket_price, available_seats
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'EVT-7K4M9Q2PXA',
      'Tech Conference',
      'Convention Center',
      'Technology',
      '2099-12-01T10:00:00Z',
      -100,
      100
    );
  });
});

test('should reject a decimal ticket price', () => {
  createEventsTable(db);

  assert.throws(() => {
    db.prepare(`
      INSERT INTO events (
        event_code, name, venue, category,
        date_time, ticket_price, available_seats
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'EVT-7K4M9Q2PXA',
      'Tech Conference',
      'Convention Center',
      'Technology',
      '2099-12-01T10:00:00Z',
      100.5,
      100
    );
  });
});

test('should reject negative available seats', () => {
  createEventsTable(db);

  assert.throws(() => {
    db.prepare(`
      INSERT INTO events (
        event_code, name, venue, category,
        date_time, ticket_price, available_seats
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'EVT-7K4M9Q2PXA',
      'Tech Conference',
      'Convention Center',
      'Technology',
      '2099-12-01T10:00:00Z',
      50000,
      -1
    );
  });
});

test('should allow zero available seats for a sold-out event', () => {
  createEventsTable(db);

  db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'EVT-7K4M9Q2PXA',
    'Tech Conference',
    'Convention Center',
    'Technology',
    '2099-12-01T10:00:00Z',
    50000,
    0
  );

  const event = db.prepare(`
    SELECT available_seats FROM events WHERE event_code = ?
  `).get('EVT-7K4M9Q2PXA');

  assert.equal(event.available_seats, 0);
});