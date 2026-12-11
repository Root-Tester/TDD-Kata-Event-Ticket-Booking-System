
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

import app from '../../src/app.js';
import db from '../../src/database/init.js';

const JWT_SECRET = process.env.JWT_SECRET;

const validEvent = () => ({
  event_code: 'EVT-7K4M9Q2PXA',
  name: 'Technology Conference',
  venue: 'Convention Center',
  category: 'Technology',
  date_time: new Date(Date.now() + 7 * 86400000).toISOString(),
  ticket_price: 50000,
  available_seats: 100,
});

let adminToken;
let customerToken;

beforeEach(() => {
  db.prepare('DELETE FROM events').run();
  db.prepare('DELETE FROM users').run();

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (?, ?, ?, ?)
  `);

  const admin = insertUser.run(
    'Admin',
    'admin@example.com',
    'test-password-hash',
    'admin'
  );

  const customer = insertUser.run(
    'Customer',
    'customer@example.com',
    'test-password-hash',
    'customer'
  );

  adminToken = jwt.sign(
    { id: admin.lastInsertRowid, role: 'admin' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  customerToken = jwt.sign(
    { id: customer.lastInsertRowid, role: 'customer' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
});

// Successful event creation

test('admin should create an event successfully', async () => {
  const event = validEvent();

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
});

test('should persist the created event in the database', async () => {
  const event = validEvent();

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 201);

  const savedEvent = db.prepare(`
    SELECT * FROM events WHERE event_code = ?
  `).get(event.event_code);

  assert.ok(savedEvent);
  assert.equal(savedEvent.name, event.name);
  assert.equal(savedEvent.venue, event.venue);
  assert.equal(savedEvent.category, event.category);
  assert.equal(savedEvent.ticket_price, event.ticket_price);
  assert.equal(savedEvent.available_seats, event.available_seats);
});

// Authentication and authorization

test('should reject event creation without an authentication token', async () => {
  const response = await request(app)
    .post('/api/events')
    .send(validEvent());

  assert.equal(response.status, 401);
});

test('should reject event creation by a customer', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${customerToken}`)
    .send(validEvent());

  assert.equal(response.status, 403);
});

// Event name validation

test('should reject an event with a missing name', async () => {
  const event = validEvent();
  delete event.name;

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 400);
});

test('should reject an event with an empty name', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), name: '   ' });

  assert.equal(response.status, 400);
});

// Event code validation

test('should reject an invalid event code', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), event_code: 'INVALID-CODE' });

  assert.equal(response.status, 400);
});

test('should reject unexpected fields during event creation', async () => {
  const event = {
    ...validEvent(),
    is_admin: true,
  };

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 400);

  const storedEvents = db.prepare(
    'SELECT COUNT(*) AS count FROM events'
  ).get();

  assert.equal(storedEvents.count, 0);
});

test('should trim whitespace from event text fields', async () => {
  const event = {
    ...validEvent(),
    name: '  Technology Conference  ',
    venue: '  Convention Center  ',
    category: '  Technology  ',
  };

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 201);

  const storedEvent = db.prepare(
    'SELECT name, venue, category FROM events WHERE id = ?'
  ).get(response.body.event.id);

  assert.equal(storedEvent.name, 'Technology Conference');
  assert.equal(storedEvent.venue, 'Convention Center');
  assert.equal(storedEvent.category, 'Technology');
});

test('should reject a duplicate event code', async () => {
  const event = validEvent();

  db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    event.event_code,
    event.name,
    event.venue,
    event.category,
    event.date_time,
    event.ticket_price,
    event.available_seats
  );

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 409);
});

// Venue and category validation

test('should reject an event with an empty venue', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), venue: '' });

  assert.equal(response.status, 400);
});

test('should reject an event with an empty category', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), category: '' });

  assert.equal(response.status, 400);
});

// Date and time validation

test('should reject an event with a past date and time', async () => {
  const pastDate = new Date(Date.now() - 86400000).toISOString();

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), date_time: pastDate });

  assert.equal(response.status, 400);
});

test('should reject an event with an invalid date and time', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), date_time: 'not-a-date' });

  assert.equal(response.status, 400);
});

// Ticket price validation

test('should reject a negative ticket price', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), ticket_price: -100 });

  assert.equal(response.status, 400);
});

test('should reject a decimal ticket price', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), ticket_price: 100.5 });

  assert.equal(response.status, 400);
});

// Available seats validation

test('should reject an event with zero available seats', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), available_seats: 0 });

  assert.equal(response.status, 400);
});

test('should reject an event with negative available seats', async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), available_seats: -10 });

  assert.equal(response.status, 400);
});

test('should publicly list only upcoming events in chronological order', async () => {
  const now = Date.now();

  const insertEvent = db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  // Insert a later upcoming event first.
  insertEvent.run(
    'EVT-7K4M9Q2PXA',
    'Later Conference',
    'Venue B',
    'Technology',
    new Date(now + 10 * 86400000).toISOString(),
    50000,
    100
  );

  // Insert a past event.
  insertEvent.run(
    'EVT-8K4M9Q2PXA',
    'Past Conference',
    'Venue C',
    'Technology',
    new Date(now - 86400000).toISOString(),
    30000,
    50
  );

  // Insert an earlier upcoming event.
  insertEvent.run(
    'EVT-9K4M9Q2PXA',
    'Earlier Conference',
    'Venue A',
    'Technology',
    new Date(now + 5 * 86400000).toISOString(),
    40000,
    75
  );

  const response = await request(app)
    .get('/api/events');

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.events.length, 2);

  assert.equal(response.body.events[0].name, 'Earlier Conference');
  assert.equal(response.body.events[1].name, 'Later Conference');

  assert.equal(
    Object.hasOwn(response.body.events[0], 'created_at'),
    false
  );

  assert.equal(
    Object.hasOwn(response.body.events[0], 'updated_at'),
    false
  );
});

test('should return an empty array when no upcoming events exist', async () => {
  const response = await request(app)
    .get('/api/events');

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.deepEqual(response.body.events, []);
});

test('should allow public event listing without authentication', async () => {
  const response = await request(app)
    .get('/api/events');

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
});
