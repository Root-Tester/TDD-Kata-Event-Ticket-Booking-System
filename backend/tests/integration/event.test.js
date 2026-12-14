
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

import app from '../../src/app.js';
import db from '../../src/database/init.js';
import { validateEventCode } from '../../src/modules/events/event.validation.js';
import {
  createEvent,
  EventCodeGenerationError,
  isEventCodeUniqueViolation,
} from '../../src/modules/events/event.service.js';

const JWT_SECRET = process.env.JWT_SECRET;

const validEvent = () => ({
  name: 'Technology Conference',
  venue: 'Convention Center',
  category: 'Technology',
  date_time: new Date(Date.now() + 7 * 86400000).toISOString(),
  ticket_price: 50000,
  available_seats: 100,
});

const EVENT_COLUMNS =
  'event_code, name, venue, category, date_time, ticket_price, available_seats';

const createStoredEvent = async () => {
  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(validEvent());

  assert.equal(response.status, 201);
  return response.body.event;
};

const readStoredEvent = (id) =>
  db.prepare(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = ?`).get(id);

const insertStartedEvent = () =>
  db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category, date_time,
      organiser_id, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'EVT-5STARTED22',
    'Started Event',
    'Old Hall',
    'Technology',
    new Date(Date.now() - 3600000).toISOString(),
    adminId,
    50000,
    100
  ).lastInsertRowid;

let adminToken;
let customerToken;
let adminId;

beforeEach(() => {
  db.prepare('DELETE FROM bookings').run();
  db.prepare('DELETE FROM events').run();
  db.prepare('DELETE FROM users').run();

  const insertUser = db.prepare(`
    INSERT INTO users (
      name, email, password_hash, role, contact_number, organisation_name
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const admin = insertUser.run(
    'Admin',
    'admin@example.com',
    'test-password-hash',
    'platform_admin',
    '+1-555-0100',
    'Admin Events'
  );
  adminId = Number(admin.lastInsertRowid);

  const customer = insertUser.run(
    'Customer',
    'customer@example.com',
    'test-password-hash',
    'customer',
    null,
    null
  );

  adminToken = jwt.sign(
    { id: admin.lastInsertRowid, role: 'platform_admin' },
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

test('admin should create an event successfully with a generated event code', async () => {
  const event = validEvent();

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.equal(validateEventCode(response.body.event.event_code), true);
  assert.equal(response.body.event.organiser_id, adminId);
  assert.equal(response.body.event.poster_name, 'Admin');
  assert.equal(response.body.event.poster_email, 'admin@example.com');
  assert.equal(response.body.event.poster_contact_number, '+1-555-0100');
  assert.equal(response.body.event.poster_organisation_name, 'Admin Events');
});

test('event poster contact details are included in public list, search, and detail responses', async () => {
  const created = await createStoredEvent();

  const [listResponse, searchResponse, detailResponse] = await Promise.all([
    request(app).get('/api/events/'),
    request(app).get('/api/events/search?name=Technology'),
    request(app).get(`/api/events/${created.id}`),
  ]);

  for (const response of [listResponse, searchResponse]) {
    assert.equal(response.status, 200);
    const listedEvent = response.body.events.find((event) => event.id === created.id);
    assert.ok(listedEvent);
    assert.equal(listedEvent.poster_name, 'Admin');
    assert.equal(listedEvent.poster_email, 'admin@example.com');
    assert.equal(listedEvent.poster_contact_number, '+1-555-0100');
    assert.equal(listedEvent.poster_organisation_name, 'Admin Events');
  }

  assert.equal(detailResponse.status, 200);
  assert.equal(detailResponse.body.event.poster_name, 'Admin');
  assert.equal(detailResponse.body.event.poster_email, 'admin@example.com');
  assert.equal(detailResponse.body.event.poster_contact_number, '+1-555-0100');
  assert.equal(detailResponse.body.event.poster_organisation_name, 'Admin Events');
});

test('platform analytics counts published events without a SQL quoting error', async () => {
  await createStoredEvent();

  const response = await request(app)
    .get('/api/platform/analytics')
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.events.total, 1);
  assert.equal(response.body.events.published, 1);
  assert.equal(response.body.bookings.total, 0);
  assert.equal(response.body.bookings.tickets, 0);
});

test('event artwork accepts a built-in template or small uploaded image and persists it', async () => {
  const template = '/images/eventsphere/music_category_icon.webp';
  const uploaded = 'data:image/png;base64,aGVsbG8=';
  const templateResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), image_url: template, description: 'A welcoming event for music fans.' });
  assert.equal(templateResponse.status, 201);
  assert.equal(templateResponse.body.event.image_url, template);
  assert.equal(templateResponse.body.event.description, 'A welcoming event for music fans.');
  const details = await request(app).get(`/api/events/${templateResponse.body.event.id}`);
  assert.equal(details.body.event.description, 'A welcoming event for music fans.');
  assert.equal(db.prepare('SELECT image_url FROM events WHERE id = ?').get(templateResponse.body.event.id).image_url, template);

  const legacyTemplate = '/images/eventsphere/music_category_icon.png';
  const legacyTemplateResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), name: 'Legacy Artwork Event', image_url: legacyTemplate });
  assert.equal(legacyTemplateResponse.status, 201);
  assert.equal(legacyTemplateResponse.body.event.image_url, legacyTemplate);

  const uploadResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), name: 'Uploaded Artwork Event', image_url: uploaded });
  assert.equal(uploadResponse.status, 201);
  assert.equal(uploadResponse.body.event.image_url, uploaded);
});

test('event artwork rejects unapproved paths and unsupported image data', async () => {
  for (const image_url of ['/uploads/arbitrary.svg', 'data:image/svg+xml;base64,PHN2Zz4=']) {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...validEvent(), image_url });
    assert.equal(response.status, 400);
  }
});

test('public operational admins can view events but cannot create them', async () => {
  const insert = db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (?, ?, ?, 'admin')
  `).run('Operational Admin', 'ops@example.com', 'test-password-hash');
  const token = jwt.sign({ id: insert.lastInsertRowid, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });

  const listing = await request(app)
    .get('/api/events/')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(listing.status, 200);

  const create = await request(app)
    .post('/api/events/')
    .set('Authorization', `Bearer ${token}`)
    .send(validEvent());
  assert.equal(create.status, 403);
});

test('operational admins can inspect moderation queues but cannot change reports or event status', async () => {
  const insert = db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (?, ?, ?, 'admin')
  `).run('Operational Admin', 'ops-moderation@example.com', 'test-password-hash');
  const token = jwt.sign({ id: insert.lastInsertRowid, role: 'admin' }, JWT_SECRET, { expiresIn: '1h' });
  const event = await createStoredEvent();
  const reportId = db.prepare(`INSERT INTO event_reports(event_id,reporter_id,reason) VALUES(?,?,?)`)
    .run(event.id, insert.lastInsertRowid, 'Needs review').lastInsertRowid;

  assert.equal((await request(app).get('/api/platform/ops/reports').set('Authorization', `Bearer ${token}`)).status, 200);
  assert.equal((await request(app).put(`/api/platform/ops/reports/${reportId}`).set('Authorization', `Bearer ${token}`).send({ status: 'reviewed' })).status, 403);
  assert.equal((await request(app).put(`/api/platform/ops/events/${event.id}/status`).set('Authorization', `Bearer ${token}`).send({ status: 'suspended' })).status, 403);
  assert.equal(db.prepare('SELECT status FROM event_reports WHERE id=?').get(reportId).status, 'open');
  assert.equal(db.prepare('SELECT moderation_status FROM events WHERE id=?').get(event.id).moderation_status, 'published');
});

test('organiser event ownership comes from authentication and blocks cross-organiser access', async () => {
  const insert = db.prepare(`
    INSERT INTO users (name,email,password_hash,role,contact_number,organisation_name)
    VALUES (?,?,?,'organiser',?,?)
  `);
  const owner = insert.run('Owner','owner@example.com','test-password-hash','+1-555-0101','Owner Events');
  const other = insert.run('Other','other@example.com','test-password-hash','+1-555-0102','Other Events');
  const ownerToken = jwt.sign({ id: owner.lastInsertRowid, role:'organiser' }, JWT_SECRET, { expiresIn:'1h' });
  const otherToken = jwt.sign({ id: other.lastInsertRowid, role:'organiser' }, JWT_SECRET, { expiresIn:'1h' });
  const created = await request(app).post('/api/events/').set('Authorization',`Bearer ${ownerToken}`).send(validEvent());
  assert.equal(created.status,201);
  assert.equal(created.body.event.organiser_id,owner.lastInsertRowid);
  assert.equal(created.body.event.poster_name, 'Owner');
  assert.equal(created.body.event.poster_email, 'owner@example.com');
  assert.equal(created.body.event.poster_contact_number, '+1-555-0101');
  assert.equal(created.body.event.poster_organisation_name, 'Owner Events');
  const eventId = created.body.event.id;
  const edit = await request(app).put(`/api/events/${eventId}`).set('Authorization',`Bearer ${otherToken}`).send(validEvent());
  assert.equal(edit.status,403);
  const adminEdit = await request(app).put(`/api/events/${eventId}`).set('Authorization',`Bearer ${adminToken}`).send(validEvent());
  assert.equal(adminEdit.status,403);
  const adminAddSeats = await request(app).post(`/api/events/${eventId}/add-seats`).set('Authorization',`Bearer ${adminToken}`).send({ seats_to_add: 10 });
  assert.equal(adminAddSeats.status,403);
  assert.equal(db.prepare('SELECT name, available_seats FROM events WHERE id = ?').get(eventId).name, validEvent().name);
  assert.equal(db.prepare('SELECT available_seats FROM events WHERE id = ?').get(eventId).available_seats, validEvent().available_seats);
  const bookings = await request(app).get(`/api/events/${eventId}/bookings`).set('Authorization',`Bearer ${otherToken}`);
  assert.equal(bookings.status,403);
  const remove = await request(app).delete(`/api/events/${eventId}`).set('Authorization',`Bearer ${otherToken}`);
  assert.equal(remove.status,403);
});

test('should persist the created event and generated event code in the database', async () => {
  const event = validEvent();

  const response = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 201);
  assert.equal(validateEventCode(response.body.event.event_code), true);

  const savedEvent = db.prepare(`
    SELECT * FROM events WHERE event_code = ?
  `).get(response.body.event.event_code);

  assert.ok(savedEvent);
  assert.equal(savedEvent.id, response.body.event.id);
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

// Event code generation and client override protection

test('should reject client attempts to supply an event code during creation', async () => {
  for (const suppliedCode of ['INVALID-CODE', 'EVT-7K4M9Q2PXA']) {
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...validEvent(), event_code: suppliedCode });

    assert.equal(response.status, 400);
  }

  const storedEvents = db.prepare(
    'SELECT COUNT(*) AS count FROM events'
  ).get();
  assert.equal(storedEvents.count, 0);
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

test('should generate unique event codes and handle collisions by retrying', () => {
  const existing = validEvent();
  const collidingCode = 'EVT-7K4M9Q2PXA';
  const fallbackCode = 'EVT-8K4M9Q2PXB';

  db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    collidingCode,
    existing.name,
    existing.venue,
    existing.category,
    existing.date_time,
    existing.ticket_price,
    existing.available_seats
  );

  let attempts = 0;
  const created = createEvent(validEvent(), {
    generateCode: () => {
      attempts += 1;
      return attempts === 1 ? collidingCode : fallbackCode;
    },
    maxAttempts: 3,
  });

  assert.equal(attempts, 2);
  assert.equal(created.event_code, fallbackCode);

  assert.throws(
    () =>
      createEvent(validEvent(), {
        generateCode: () => collidingCode,
        maxAttempts: 3,
      }),
    EventCodeGenerationError
  );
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

test('should retrieve an individual event by ID', async () => {
  const created = await createStoredEvent();

  const response = await request(app)
    .get(`/api/events/${created.id}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.event.id, created.id);
  assert.equal(response.body.event.event_code, created.event_code);
  assert.equal(response.body.event.name, created.name);
});

test('should let an administrator retrieve past and upcoming events together', async () => {
  const insertEvent = db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertEvent.run(
    'EVT-PASTADMIN1',
    'Past Admin Event',
    'Old Hall',
    'Technology',
    new Date(Date.now() - 86400000).toISOString(),
    30000,
    50
  );
  insertEvent.run(
    'EVT-FUTADMIN11',
    'Future Admin Event',
    'Main Hall',
    'Technology',
    new Date(Date.now() + 86400000).toISOString(),
    50000,
    100
  );

  const response = await request(app)
    .get('/api/events')
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.events.length, 2);
  assert.ok(
    response.body.events.some((event) => event.name === 'Past Admin Event')
  );
  assert.ok(
    response.body.events.some((event) => event.name === 'Future Admin Event')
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

// Helper for inserting events specifically for search tests.
const insertEventForSearchTest = ({
  eventCode,
  name,
  venue,
  category,
  dateTime,
  ticketPrice,
  availableSeats = 100,
}) => {
  return db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventCode,
    name,
    venue,
    category,
    dateTime,
    ticketPrice,
    availableSeats
  );
};

// Generates a future ISO date-time at 12:00 UTC.
const futureDateForSearchTest = (days) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(12, 0, 0, 0);
  return date.toISOString();
};

test('should search events by case-insensitive partial event name', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: 'Technology Conference',
    venue: 'Hall A',
    category: 'Technology',
    dateTime: futureDateForSearchTest(5),
    ticketPrice: 50000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-8K4M9Q2PXA',
    name: 'Music Festival',
    venue: 'Hall B',
    category: 'Music',
    dateTime: futureDateForSearchTest(6),
    ticketPrice: 30000,
  });

  const response = await request(app)
    .get('/api/events/search?name=TECHNOLOGY');

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.events.length, 1);
  assert.equal(response.body.events[0].name, 'Technology Conference');
});

test('should search events by partial venue name', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: 'Developer Meetup',
    venue: 'Bhilai Convention Center',
    category: 'Technology',
    dateTime: futureDateForSearchTest(5),
    ticketPrice: 20000,
  });

  const response = await request(app)
    .get('/api/events/search?venue=convention');

  assert.equal(response.status, 200);
  assert.equal(response.body.events.length, 1);
  assert.equal(response.body.events[0].venue, 'Bhilai Convention Center');
});

test('should search events by case-insensitive category', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: 'Developer Meetup',
    venue: 'Hall A',
    category: 'Technology',
    dateTime: futureDateForSearchTest(5),
    ticketPrice: 20000,
  });

  const response = await request(app)
    .get('/api/events/search?category=TECH');

  assert.equal(response.status, 200);
  assert.equal(response.body.events.length, 1);
  assert.equal(response.body.events[0].category, 'Technology');
});

test('should filter events within an inclusive date range', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: 'Early Event',
    venue: 'Hall A',
    category: 'Technology',
    dateTime: futureDateForSearchTest(3),
    ticketPrice: 20000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-8K4M9Q2PXA',
    name: 'Matching Event',
    venue: 'Hall B',
    category: 'Technology',
    dateTime: futureDateForSearchTest(6),
    ticketPrice: 30000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-9K4M9Q2PXA',
    name: 'Late Event',
    venue: 'Hall C',
    category: 'Technology',
    dateTime: futureDateForSearchTest(10),
    ticketPrice: 40000,
  });

  const dateFrom = futureDateForSearchTest(5).slice(0, 10);
  const dateTo = futureDateForSearchTest(7).slice(0, 10);

  const response = await request(app)
    .get(`/api/events/search?dateFrom=${dateFrom}&dateTo=${dateTo}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.events.length, 1);
  assert.equal(response.body.events[0].name, 'Matching Event');
});

test('should filter events within an inclusive ticket price range', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: 'Budget Event',
    venue: 'Hall A',
    category: 'Technology',
    dateTime: futureDateForSearchTest(5),
    ticketPrice: 5000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-8K4M9Q2PXA',
    name: 'Matching Event',
    venue: 'Hall B',
    category: 'Technology',
    dateTime: futureDateForSearchTest(6),
    ticketPrice: 20000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-9K4M9Q2PXA',
    name: 'Expensive Event',
    venue: 'Hall C',
    category: 'Technology',
    dateTime: futureDateForSearchTest(7),
    ticketPrice: 60000,
  });

  const response = await request(app)
    .get('/api/events/search?minPrice=10000&maxPrice=30000');

  assert.equal(response.status, 200);
  assert.equal(response.body.events.length, 1);
  assert.equal(response.body.events[0].name, 'Matching Event');
});

test('should combine multiple search filters using AND behaviour', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: 'Technology Conference',
    venue: 'Hall A',
    category: 'Technology',
    dateTime: futureDateForSearchTest(5),
    ticketPrice: 20000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-8K4M9Q2PXA',
    name: 'Technology Conference',
    venue: 'Hall B',
    category: 'Technology',
    dateTime: futureDateForSearchTest(6),
    ticketPrice: 80000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-9K4M9Q2PXA',
    name: 'Music Conference',
    venue: 'Hall C',
    category: 'Music',
    dateTime: futureDateForSearchTest(7),
    ticketPrice: 20000,
  });

  const response = await request(app)
    .get('/api/events/search?name=technology&category=technology&maxPrice=50000');

  assert.equal(response.status, 200);
  assert.equal(response.body.events.length, 1);
  assert.equal(response.body.events[0].venue, 'Hall A');
});

test('should reject event search when no filters are supplied', async () => {
  const response = await request(app)
    .get('/api/events/search');

  assert.equal(response.status, 400);
});

test('should reject invalid search filter values', async () => {
  const response = await request(app)
    .get('/api/events/search?minPrice=-100');

  assert.equal(response.status, 400);
});

test('should return an empty array when no events match the search', async () => {
  const response = await request(app)
    .get('/api/events/search?name=nonexistent');

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.deepEqual(response.body.events, []);
});

test('should not return past events in search results', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: 'Technology Conference',
    venue: 'Hall A',
    category: 'Technology',
    dateTime: new Date(Date.now() - 86400000).toISOString(),
    ticketPrice: 20000,
  });

  const response = await request(app)
    .get('/api/events/search?name=technology');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body.events, []);
});

test('should treat percent signs as literal search characters', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: '100% Real Tech',
    venue: 'Hall A',
    category: 'Technology',
    dateTime: futureDateForSearchTest(5),
    ticketPrice: 20000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-8K4M9Q2PXA',
    name: '1000 Real Tech',
    venue: 'Hall B',
    category: 'Technology',
    dateTime: futureDateForSearchTest(6),
    ticketPrice: 20000,
  });

  const response = await request(app)
    .get('/api/events/search?name=%25');

  assert.equal(response.status, 200);
  assert.equal(response.body.events.length, 1);
  assert.equal(response.body.events[0].name, '100% Real Tech');
});

test('should treat underscores as literal search characters', async () => {
  insertEventForSearchTest({
    eventCode: 'EVT-7K4M9Q2PXA',
    name: 'Tech_Meetup',
    venue: 'Hall A',
    category: 'Technology',
    dateTime: futureDateForSearchTest(5),
    ticketPrice: 20000,
  });

  insertEventForSearchTest({
    eventCode: 'EVT-8K4M9Q2PXA',
    name: 'TechXMeetup',
    venue: 'Hall B',
    category: 'Technology',
    dateTime: futureDateForSearchTest(6),
    ticketPrice: 20000,
  });

  const response = await request(app)
    .get('/api/events/search?name=_');

  assert.equal(response.status, 200);
  assert.equal(response.body.events.length, 1);
  assert.equal(response.body.events[0].name, 'Tech_Meetup');
});

test('should reject an impossible calendar date in search filters', async () => {
  const response = await request(app)
    .get('/api/events/search?dateFrom=2027-02-30');

  assert.equal(response.status, 400);
});

test('should reject a reversed date range', async () => {
  const response = await request(app)
    .get('/api/events/search?dateFrom=2027-02-20&dateTo=2027-02-10');

  assert.equal(response.status, 400);
});

test('should reject a reversed ticket price range', async () => {
  const response = await request(app)
    .get('/api/events/search?minPrice=50000&maxPrice=10000');

  assert.equal(response.status, 400);
});

test('admin should update an existing event successfully', async () => {
  const event = validEvent();

  // First, create an event.
  const createResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(createResponse.status, 201);

  const eventId = createResponse.body.event.id;

  // Prepare updated event details.
  const updatedEvent = {
    ...event,
    name: 'Updated Technology Conference',
    venue: 'New Convention Center',
    category: 'Education',
    ticket_price: 75000,
    available_seats: 150,
  };

  // Attempt to update the event.
  const updateResponse = await request(app)
    .put(`/api/events/${eventId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send(updatedEvent);

  assert.equal(updateResponse.status, 200);
  assert.equal(updateResponse.body.success, true);
  assert.equal(updateResponse.body.event.event_code, createResponse.body.event.event_code);
  assert.equal(updateResponse.body.event.name, updatedEvent.name);
  assert.equal(updateResponse.body.event.venue, updatedEvent.venue);
  assert.equal(updateResponse.body.event.category, updatedEvent.category);
  assert.equal(updateResponse.body.event.date_time, updatedEvent.date_time);
  assert.equal(updateResponse.body.event.ticket_price, updatedEvent.ticket_price);
  assert.equal(updateResponse.body.event.available_seats, updatedEvent.available_seats);
});

test('should reject event update without authentication', async () => {
  const event = validEvent();

  const createResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  const eventId = createResponse.body.event.id;

  const response = await request(app)
    .put(`/api/events/${eventId}`)
    .send(event);

  assert.equal(response.status, 401);
});

test('should reject event update by a customer', async () => {
  const event = validEvent();

  const createResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  const eventId = createResponse.body.event.id;

  const response = await request(app)
    .put(`/api/events/${eventId}`)
    .set('Authorization', `Bearer ${customerToken}`)
    .send(event);

  assert.equal(response.status, 403);
});

test('should return 404 when updating a nonexistent event', async () => {
  const response = await request(app)
    .put('/api/events/999999')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(validEvent());

  assert.equal(response.status, 404);
});

test('should reject an invalid event ID', async () => {
  const response = await request(app)
    .put('/api/events/abc')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(validEvent());

  assert.equal(response.status, 400);
});

test('should reject an event update with missing fields', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const event = validEvent();
  delete event.venue;

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('should reject an event update with unexpected fields', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const event = {
    ...validEvent(),
    unexpected_field: 'not allowed',
  };

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('should reject an event update with an empty name', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const event = {
    ...validEvent(),
    name: '   ',
  };

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send(event);

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('should reject client attempts to override event_code when updating an event and preserve the existing code', async () => {
  const firstResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(validEvent());

  assert.equal(firstResponse.status, 201);
  const createdEvent = firstResponse.body.event;

  for (const overrideCode of ['EVT-8K4M9Q2PXA', 'INVALID-CODE']) {
    const response = await request(app)
      .put(`/api/events/${createdEvent.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...validEvent(),
        event_code: overrideCode,
      });

    assert.equal(response.status, 400);
  }

  const stored = db
    .prepare('SELECT event_code FROM events WHERE id = ?')
    .get(createdEvent.id);
  assert.equal(stored.event_code, createdEvent.event_code);
});

test('should reject an event update with a negative ticket price', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      ...validEvent(),
      ticket_price: -100,
    });

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('should reject an event update with a decimal ticket price', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      ...validEvent(),
      ticket_price: 100.5,
    });

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('should reject an event update with zero available seats', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      ...validEvent(),
      available_seats: 0,
    });

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('should reject an event update with negative available seats', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      ...validEvent(),
      available_seats: -5,
    });

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('should reject an event update with an invalid date-time', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      ...validEvent(),
      date_time: 'not-a-valid-date',
    });

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('should reject an event update with a past date-time', async () => {
  const stored = await createStoredEvent();
  const before = readStoredEvent(stored.id);

  const response = await request(app)
    .put(`/api/events/${stored.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      ...validEvent(),
      date_time: new Date(Date.now() - 86400000).toISOString(),
    });

  assert.equal(response.status, 400);

  assert.deepEqual(readStoredEvent(stored.id), before);
});

test('admin should delete an existing event successfully', async () => {
  const createResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(validEvent());

  assert.equal(createResponse.status, 201);

  const eventId = createResponse.body.event.id;

  const response = await request(app)
    .delete(`/api/events/${eventId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(response.status, 204);

  const deletedEvent = db
    .prepare('SELECT id FROM events WHERE id = ?')
    .get(eventId);

  assert.equal(deletedEvent, undefined);
});

test('should reject event deletion without authentication', async () => {
  const response = await request(app)
    .delete('/api/events/1');

  assert.equal(response.status, 401);
});

test('should reject event deletion by a customer', async () => {
  const response = await request(app)
    .delete('/api/events/1')
    .set('Authorization', `Bearer ${customerToken}`);

  assert.equal(response.status, 403);
});

test('should return 404 when deleting a nonexistent event', async () => {
  const response = await request(app)
    .delete('/api/events/999999')
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(response.status, 404);
});

test('should reject an invalid event ID during deletion', async () => {
  const response = await request(app)
    .delete('/api/events/abc')
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(response.status, 400);
});

test('should reject a zero event ID during deletion', async () => {
  const response = await request(app)
    .delete('/api/events/0')
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(response.status, 400);
});

test('should prevent an administrator from deleting an event with a booking', async () => {
  const createResponse = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(validEvent());

  assert.equal(createResponse.status, 201);
  const eventId = createResponse.body.event.id;

  const customer = db.prepare(
    'SELECT id FROM users WHERE email = ?'
  ).get('customer@example.com');

  const bookingResult = db.prepare(`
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
    customer.id,
    eventId,
    2,
    50000,
    100000,
    'confirmed'
  );

  const response = await request(app)
    .delete(`/api/events/${eventId}`)
    .set('Authorization', `Bearer ${adminToken}`);

  assert.equal(response.status, 409);

  const existingEvent = db.prepare(
    'SELECT id FROM events WHERE id = ?'
  ).get(eventId);
  const existingBooking = db.prepare(
    'SELECT id FROM bookings WHERE id = ?'
  ).get(bookingResult.lastInsertRowid);

  assert.ok(existingEvent);
  assert.ok(existingBooking);
});

describe('POST /api/events/:id/add-seats', () => {
  test('should allow the event poster to add seats and return the updated event', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const response = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: 20 });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.event.available_seats, 120);
  });

  test('should increment the existing available seats', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: 20 });

    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);

    assert.equal(event.available_seats, 120);
  });

  test('should persist the updated seat count in the database', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const response = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: 35 });

    assert.equal(response.status, 200);

    const storedEvent = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);

    assert.equal(storedEvent.available_seats, 135);
  });

  test('should reject an unauthenticated add-seats request', async () => {
    const response = await request(app)
      .post('/api/events/1/add-seats')
      .send({ seats_to_add: 20 });

    assert.equal(response.status, 401);
  });

  test('should reject an add-seats request by a customer', async () => {
    const response = await request(app)
      .post('/api/events/1/add-seats')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ seats_to_add: 20 });

    assert.equal(response.status, 403);
  });

  test('should return 404 for a non-existent event ID', async () => {
    const response = await request(app)
      .post('/api/events/999999/add-seats')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: 20 });

    assert.equal(response.status, 404);
  });

  test('should reject invalid event IDs', async () => {
    for (const eventId of ['abc', '0', '-1', '1.5', '9007199254740992']) {
      const response = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats_to_add: 20 });

      assert.equal(response.status, 400);
    }
  });

  test('should reject zero seats', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const response = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: 0 });

    assert.equal(response.status, 400);
  });

  test('should reject negative seats', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const response = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: -10 });

    assert.equal(response.status, 400);
  });

  test('should reject decimal seats', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const response = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: 10.5 });

    assert.equal(response.status, 400);
  });

  test('should reject missing seats_to_add', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const response = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});

    assert.equal(response.status, 400);
  });

  test('should reject string seat values', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const response = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: '20' });

    assert.equal(response.status, 400);
  });

  test('should reject unexpected request fields', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const response = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats_to_add: 20, unexpected: true });

    assert.equal(response.status, 400);
  });

  test('should reject unsafe integers and seat totals outside the safe integer range', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    for (const seatsToAdd of [
      Number.MAX_SAFE_INTEGER + 1,
      Number.MAX_SAFE_INTEGER,
    ]) {
      const response = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats_to_add: seatsToAdd });

      assert.equal(response.status, 400);
    }
  });

  test('should reject missing and malformed request bodies', async () => {
    const createResponse = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(validEvent());

    assert.equal(createResponse.status, 201);
    const eventId = createResponse.body.event.id;

    const missingBodyResponse = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(missingBodyResponse.status, 400);

    const malformedBodyResponse = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'application/json')
      .send('{"seats_to_add":');

    assert.equal(malformedBodyResponse.status, 400);
  });
});

// Event code generation: collisions, retries and error classification

test('should retry only the colliding attempts and leave exactly one new row', () => {
  const existing = validEvent();
  const collidingCode = 'EVT-7K4M9Q2PXA';

  db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    collidingCode,
    existing.name,
    existing.venue,
    existing.category,
    existing.date_time,
    existing.ticket_price,
    existing.available_seats
  );

  const codes = [collidingCode, collidingCode, 'EVT-9K4M9Q2PXC'];
  let attempts = 0;
  const created = createEvent(validEvent(), {
    generateCode: () => codes[attempts++],
    maxAttempts: 5,
  });

  assert.equal(attempts, 3);
  assert.equal(created.event_code, 'EVT-9K4M9Q2PXC');
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM events').get().count, 2);
});

test('should stop after exactly maxAttempts collisions and not insert a row', () => {
  const existing = validEvent();
  const collidingCode = 'EVT-7K4M9Q2PXA';

  db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    collidingCode,
    existing.name,
    existing.venue,
    existing.category,
    existing.date_time,
    existing.ticket_price,
    existing.available_seats
  );

  let attempts = 0;
  assert.throws(
    () =>
      createEvent(validEvent(), {
        generateCode: () => {
          attempts += 1;
          return collidingCode;
        },
        maxAttempts: 4,
      }),
    (error) => {
      assert.ok(error instanceof EventCodeGenerationError);
      assert.equal(error.code, undefined);
      assert.equal(error.message.includes(collidingCode), false);
      return true;
    }
  );

  assert.equal(attempts, 4);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM events').get().count, 1);
});

test('should reject an invalid maxAttempts option', () => {
  for (const maxAttempts of [0, -1, 1.5, Number.NaN, '3']) {
    assert.throws(
      () =>
        createEvent(validEvent(), {
          generateCode: () => 'EVT-7K4M9Q2PXA',
          maxAttempts,
        }),
      RangeError
    );
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM events').get().count, 0);
});

test('isEventCodeUniqueViolation recognises only a unique violation on events.event_code', () => {
  const make = (code, message) => Object.assign(new Error(message), { code });

  assert.equal(
    isEventCodeUniqueViolation(
      make('SQLITE_CONSTRAINT_UNIQUE', 'UNIQUE constraint failed: events.event_code')
    ),
    true
  );
  assert.equal(
    isEventCodeUniqueViolation(
      make('SQLITE_CONSTRAINT_UNIQUE', 'UNIQUE constraint failed: events.name')
    ),
    false
  );
  assert.equal(
    isEventCodeUniqueViolation(
      make('SQLITE_CONSTRAINT_PRIMARYKEY', 'UNIQUE constraint failed: events.id')
    ),
    false
  );
  assert.equal(
    isEventCodeUniqueViolation(
      make('SQLITE_CONSTRAINT_NOTNULL', 'NOT NULL constraint failed: events.event_code')
    ),
    false
  );
  assert.equal(isEventCodeUniqueViolation(new TypeError('boom')), false);
  assert.equal(isEventCodeUniqueViolation(null), false);
  assert.equal(isEventCodeUniqueViolation(undefined), false);
});

test('should return distinct generated codes for several events created through the API', async () => {
  const codes = new Set();
  for (let i = 0; i < 10; i += 1) {
    const created = await createStoredEvent();
    assert.equal(validateEventCode(created.event_code), true);
    codes.add(created.event_code);
  }
  assert.equal(codes.size, 10);
});

// Event update: success, immutability and started-event restriction

test('event poster can update every editable field and keeps the event code', async () => {
  const created = await createStoredEvent();
  const changes = {
    name: 'Renamed Conference',
    venue: 'Another Hall',
    category: 'Education',
    date_time: new Date(Date.now() + 14 * 86400000).toISOString(),
    ticket_price: 75000,
    available_seats: 150,
  };

  const response = await request(app)
    .put(`/api/events/${created.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send(changes);

  assert.equal(response.status, 200);
  assert.equal(response.body.event.id, created.id);
  assert.equal(response.body.event.event_code, created.event_code);

  assert.deepEqual(readStoredEvent(created.id), {
    event_code: created.event_code,
    ...changes,
  });
});

test('should reject an update that resends the existing event code unchanged', async () => {
  const created = await createStoredEvent();

  const response = await request(app)
    .put(`/api/events/${created.id}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), name: 'Changed', event_code: created.event_code });

  assert.equal(response.status, 400);
  assert.equal(readStoredEvent(created.id).name, created.name);
});

test('should reject an update that includes event_code as null or non-string', async () => {
  const created = await createStoredEvent();

  for (const value of [null, 12345, {}, []]) {
    const response = await request(app)
      .put(`/api/events/${created.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...validEvent(), event_code: value });

    assert.equal(response.status, 400);
  }
  assert.equal(readStoredEvent(created.id).event_code, created.event_code);
});

test('should not allow editing an event that has already started', async () => {
  const startedId = insertStartedEvent();
  const before = readStoredEvent(startedId);

  const response = await request(app)
    .put(`/api/events/${startedId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), name: 'Attempted Edit' });

  assert.equal(response.status, 409);
  assert.equal(response.body.success, false);
  assert.deepEqual(readStoredEvent(startedId), before);
});

test('should still report 404 (not 409) when updating a nonexistent event with a valid payload', async () => {
  const response = await request(app)
    .put('/api/events/999999')
    .set('Authorization', `Bearer ${adminToken}`)
    .send(validEvent());

  assert.equal(response.status, 404);
});

test('should validate input before reporting that an event has started', async () => {
  const startedId = insertStartedEvent();

  const response = await request(app)
    .put(`/api/events/${startedId}`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ ...validEvent(), ticket_price: -1 });

  assert.equal(response.status, 400);
});
