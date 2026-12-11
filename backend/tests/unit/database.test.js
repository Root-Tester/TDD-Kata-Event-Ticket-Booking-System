
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import * as databaseSchema from '../../src/database/schema.js';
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

const createBookingsTable = () => {
  assert.equal(
    typeof databaseSchema.createBookingsTable,
    'function',
    'createBookingsTable(db) must be exported'
  );
  databaseSchema.createBookingsTable(db);
};

const createValidBookingReferences = () => {
  createEventsTable(db);

  const user = db.prepare(`
    INSERT INTO users (name, email, password_hash)
    VALUES (?, ?, ?)
  `).run('Booking User', 'booking@example.com', 'hashed_password');

  const event = db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'EVT-7K4M9Q2PXA',
    'Booking Conference',
    'Convention Center',
    'Technology',
    '2099-12-01T10:00:00Z',
    50000,
    100
  );

  return {
    userId: user.lastInsertRowid,
    eventId: event.lastInsertRowid,
  };
};

const insertValidBooking = (overrides = {}) => {
  const references = createValidBookingReferences();
  createBookingsTable();

  return db.prepare(`
    INSERT INTO bookings (
      user_id,
      event_id,
      quantity,
      unit_price_snapshot,
      total_price,
      status
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    overrides.userId ?? references.userId,
    overrides.eventId ?? references.eventId,
    overrides.quantity ?? 2,
    overrides.unitPriceSnapshot ?? 50000,
    overrides.totalPrice ?? 100000,
    overrides.status ?? 'confirmed'
  );
};

test('should create the bookings table', () => {
  createBookingsTable();

  const result = db.prepare(`
    SELECT name FROM sqlite_master
    WHERE type = 'table' AND name = 'bookings'
  `).get();

  assert.ok(result);
});

test('should contain all expected booking columns', () => {
  createBookingsTable();

  const columns = db.prepare('PRAGMA table_info(bookings)').all();
  const columnNames = columns.map((column) => column.name);

  assert.deepEqual(columnNames, [
    'id',
    'user_id',
    'event_id',
    'quantity',
    'unit_price_snapshot',
    'total_price',
    'booked_at',
    'status',
  ]);
});

test('should insert a valid booking', () => {
  const result = insertValidBooking();

  const booking = db.prepare(
    'SELECT * FROM bookings WHERE id = ?'
  ).get(result.lastInsertRowid);

  assert.ok(booking);
  assert.equal(booking.quantity, 2);
  assert.equal(booking.unit_price_snapshot, 50000);
  assert.equal(booking.total_price, 100000);
});

test('should reject a booking with a missing user', () => {
  createBookingsTable();
  createEventsTable(db);

  const event = db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    'EVT-7K4M9Q2PXA',
    'Booking Conference',
    'Convention Center',
    'Technology',
    '2099-12-01T10:00:00Z',
    50000,
    100
  );

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(999999, event.lastInsertRowid, 1, 50000, 50000);
  });
});

test('should reject a booking with a missing event', () => {
  createBookingsTable();

  const user = db.prepare(`
    INSERT INTO users (name, email, password_hash)
    VALUES (?, ?, ?)
  `).run('Booking User', 'booking@example.com', 'hashed_password');

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(user.lastInsertRowid, 999999, 1, 50000, 50000);
  });
});

test('should prevent deleting a user with booking history', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  db.prepare(`
    INSERT INTO bookings (
      user_id, event_id, quantity,
      unit_price_snapshot, total_price
    )
    VALUES (?, ?, ?, ?, ?)
  `).run(references.userId, references.eventId, 1, 50000, 50000);

  assert.throws(() => {
    db.prepare('DELETE FROM users WHERE id = ?').run(references.userId);
  });
});

test('should prevent deleting an event with booking history', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  db.prepare(`
    INSERT INTO bookings (
      user_id, event_id, quantity,
      unit_price_snapshot, total_price
    )
    VALUES (?, ?, ?, ?, ?)
  `).run(references.userId, references.eventId, 1, 50000, 50000);

  assert.throws(() => {
    db.prepare('DELETE FROM events WHERE id = ?').run(references.eventId);
  });
});

test('should require booking quantity to be an integer at least 1', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      user_id, event_id, quantity,
      unit_price_snapshot, total_price
    )
    VALUES (?, ?, ?, ?, ?)
  `);

  insertBooking.run(references.userId, references.eventId, 1, 50000, 50000);
});

test('should reject a negative booking quantity', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(references.userId, references.eventId, -1, 50000, -50000);
  });
});

test('should reject a zero booking quantity', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(references.userId, references.eventId, 0, 50000, 0);
  });
});

test('should reject a decimal booking quantity', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(references.userId, references.eventId, 1.5, 50000, 75000);
  });
});

test('should accept a non-negative integer unit price snapshot', () => {
  const result = insertValidBooking({
    quantity: 1,
    unitPriceSnapshot: 0,
    totalPrice: 0,
  });

  const booking = db.prepare(
    'SELECT unit_price_snapshot FROM bookings WHERE id = ?'
  ).get(result.lastInsertRowid);

  assert.equal(booking.unit_price_snapshot, 0);
});

test('should reject a negative unit price snapshot', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(references.userId, references.eventId, 1, -1, 0);
  });
});

test('should reject a decimal unit price snapshot', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(references.userId, references.eventId, 1, 100.5, 100.5);
  });
});

test('should accept a non-negative integer total price', () => {
  const result = insertValidBooking({
    quantity: 1,
    unitPriceSnapshot: 0,
    totalPrice: 0,
  });

  const booking = db.prepare(
    'SELECT total_price FROM bookings WHERE id = ?'
  ).get(result.lastInsertRowid);

  assert.equal(booking.total_price, 0);
});

test('should reject a negative total price', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(references.userId, references.eventId, 1, 50000, -50000);
  });
});

test('should reject a decimal total price', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  assert.throws(() => {
    db.prepare(`
      INSERT INTO bookings (
        user_id, event_id, quantity,
        unit_price_snapshot, total_price
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(references.userId, references.eventId, 1, 50000, 50000.5);
  });
});

test('should default booking status to confirmed', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  const result = db.prepare(`
    INSERT INTO bookings (
      user_id, event_id, quantity,
      unit_price_snapshot, total_price
    )
    VALUES (?, ?, ?, ?, ?)
  `).run(references.userId, references.eventId, 1, 50000, 50000);

  const booking = db.prepare(
    'SELECT status FROM bookings WHERE id = ?'
  ).get(result.lastInsertRowid);

  assert.equal(booking.status, 'confirmed');
});

test('should accept only confirmed and cancelled booking statuses', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      user_id, event_id, quantity,
      unit_price_snapshot, total_price, status
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertBooking.run(
    references.userId,
    references.eventId,
    1,
    50000,
    50000,
    'confirmed'
  );
  insertBooking.run(
    references.userId,
    references.eventId,
    1,
    50000,
    50000,
    'cancelled'
  );

  assert.throws(() => {
    insertBooking.run(
      references.userId,
      references.eventId,
      1,
      50000,
      50000,
      'pending'
    );
  });
});

test('should generate a booking timestamp automatically', () => {
  const references = createValidBookingReferences();
  createBookingsTable();

  const result = db.prepare(`
    INSERT INTO bookings (
      user_id, event_id, quantity,
      unit_price_snapshot, total_price
    )
    VALUES (?, ?, ?, ?, ?)
  `).run(references.userId, references.eventId, 1, 50000, 50000);

  const booking = db.prepare(
    'SELECT booked_at FROM bookings WHERE id = ?'
  ).get(result.lastInsertRowid);

  assert.equal(typeof booking.booked_at, 'string');
  assert.ok(booking.booked_at.length > 0);
});