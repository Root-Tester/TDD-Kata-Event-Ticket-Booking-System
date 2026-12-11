import { test, beforeEach, afterEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';

import app from '../../src/app.js';
import db from '../../src/database/init.js';

const JWT_SECRET = process.env.JWT_SECRET;

let adminToken;
let customerToken;
let customerId;

const insertEvent = ({
  dateTime = new Date(Date.now() + 7 * 86400000).toISOString(),
  ticketPrice = 50000,
  availableSeats = 100,
} = {}) => {
  const result = db.prepare(`
    INSERT INTO events (
      event_code,
      name,
      venue,
      category,
      date_time,
      ticket_price,
      available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    `EVT-${Date.now()}-${Math.random()}`,
    'Booking Conference',
    'Convention Center',
    'Technology',
    dateTime,
    ticketPrice,
    availableSeats
  );

  return result.lastInsertRowid;
};

const bookingRequest = (eventId, token = customerToken) => {
  const apiRequest = request(app).post(`/api/events/${eventId}/book`);
  if (token) {
    apiRequest.set('Authorization', `Bearer ${token}`);
  }
  return apiRequest;
};

const cancellationRequest = (bookingId, token = customerToken) => {
  const apiRequest = request(app).post(
    `/api/bookings/${bookingId}/cancel`
  );
  if (token) {
    apiRequest.set('Authorization', `Bearer ${token}`);
  }
  return apiRequest;
};

const getBookingCount = () => {
  return db.prepare('SELECT COUNT(*) AS count FROM bookings').get().count;
};

const insertBooking = ({
  userId = customerId,
  eventId,
  quantity = 1,
  unitPriceSnapshot = 50000,
  totalPrice = quantity * unitPriceSnapshot,
  bookedAt = '2026-12-01T10:00:00.000Z',
  status = 'confirmed',
}) => {
  const result = db.prepare(`
    INSERT INTO bookings (
      user_id,
      event_id,
      quantity,
      unit_price_snapshot,
      total_price,
      booked_at,
      status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    eventId,
    quantity,
    unitPriceSnapshot,
    totalPrice,
    bookedAt,
    status
  );

  return result.lastInsertRowid;
};

const createBookingRecord = ({
  userId = customerId,
  quantity = 3,
  availableSeats = 7,
  dateTime = new Date(Date.now() + 7 * 86400000).toISOString(),
  status = 'confirmed',
} = {}) => {
  const eventId = insertEvent({ availableSeats, dateTime });
  const bookingId = insertBooking({
    userId,
    eventId,
    quantity,
    status,
  });

  return { bookingId, eventId };
};

beforeEach(() => {
  db.prepare('DELETE FROM bookings').run();
  db.prepare('DELETE FROM events').run();
  db.prepare('DELETE FROM users').run();

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role)
    VALUES (?, ?, ?, ?)
  `);

  const admin = insertUser.run(
    'Admin',
    'booking-admin@example.com',
    'test-password-hash',
    'admin'
  );
  const customer = insertUser.run(
    'Customer',
    'booking-customer@example.com',
    'test-password-hash',
    'customer'
  );
  customerId = customer.lastInsertRowid;

  adminToken = jwt.sign(
    { id: admin.lastInsertRowid, role: 'admin' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
  customerToken = jwt.sign(
    { id: customerId, role: 'customer' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
});

afterEach(() => {
  db.prepare('DELETE FROM bookings').run();
  db.prepare('DELETE FROM events').run();
  db.prepare('DELETE FROM users').run();
});

describe('POST /api/events/:id/book', () => {
  test('allows an authenticated customer to book an upcoming event', async () => {
    const eventId = insertEvent({
      ticketPrice: 1250,
      availableSeats: 10,
    });

    const response = await bookingRequest(eventId)
      .send({ quantity: 2 });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.deepEqual(response.body.booking, {
      id: response.body.booking.id,
      user_id: customerId,
      event_id: eventId,
      quantity: 2,
      unit_price_snapshot: 1250,
      total_price: 2500,
      booked_at: response.body.booking.booked_at,
      status: 'confirmed',
    });
    assert.equal(typeof response.body.booking.id, 'number');
    assert.equal(typeof response.body.booking.booked_at, 'string');
    assert.ok(response.body.booking.booked_at.length > 0);
  });

  test('decreases available seats by the requested quantity', async () => {
    const eventId = insertEvent({ availableSeats: 10 });

    const response = await bookingRequest(eventId)
      .send({ quantity: 3 });

    assert.equal(response.status, 201);

    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(event.available_seats, 7);
  });

  test('persists a successful booking in the database', async () => {
    const eventId = insertEvent({
      ticketPrice: 1750,
      availableSeats: 10,
    });

    const response = await bookingRequest(eventId)
      .send({ quantity: 4 });

    assert.equal(response.status, 201);

    const booking = db.prepare(
      'SELECT * FROM bookings WHERE id = ?'
    ).get(response.body.booking.id);
    assert.ok(booking);
    assert.equal(booking.user_id, customerId);
    assert.equal(booking.event_id, eventId);
    assert.equal(booking.quantity, 4);
    assert.equal(booking.unit_price_snapshot, 1750);
    assert.equal(booking.total_price, 7000);
    assert.equal(booking.status, 'confirmed');
    assert.ok(booking.booked_at.length > 0);
  });

  test('rejects a booking without authentication', async () => {
    const eventId = insertEvent();

    const response = await bookingRequest(eventId, null)
      .send({ quantity: 1 });

    assert.equal(response.status, 401);
  });

  test('rejects an administrator attempting to book tickets', async () => {
    const eventId = insertEvent();

    const response = await bookingRequest(eventId, adminToken)
      .send({ quantity: 1 });

    assert.equal(response.status, 403);
  });

  test('returns 404 when the event does not exist', async () => {
    const response = await bookingRequest(999999)
      .send({ quantity: 1 });

    assert.equal(response.status, 404);
  });

  test('rejects invalid event IDs', async () => {
    for (const eventId of [
      'not-a-number',
      '0',
      '-1',
      '1.5',
      '9007199254740992',
    ]) {
      const response = await bookingRequest(eventId)
        .send({ quantity: 1 });

      assert.equal(response.status, 400, `event ID: ${eventId}`);
    }
  });

  test('rejects missing, malformed, or unexpected request bodies', async () => {
    const eventId = insertEvent();
    const requests = [
      bookingRequest(eventId),
      bookingRequest(eventId).send({}),
      bookingRequest(eventId)
        .set('Content-Type', 'application/json')
        .send('{"quantity":'),
      bookingRequest(eventId).send({ quantity: 1, unexpected: true }),
    ];

    for (const apiRequest of requests) {
      const response = await apiRequest;
      assert.equal(response.status, 400);
    }
  });

  test('rejects invalid booking quantities', async () => {
    const eventId = insertEvent();

    for (const quantity of [
      0,
      -1,
      1.5,
      '2',
      null,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      const response = await bookingRequest(eventId)
        .send({ quantity });

      assert.equal(response.status, 400, `quantity: ${String(quantity)}`);
    }
  });

  test('returns 409 and preserves inventory when seats are insufficient', async () => {
    const eventId = insertEvent({ availableSeats: 2 });

    const response = await bookingRequest(eventId)
      .send({ quantity: 3 });

    assert.equal(response.status, 409);
    assert.equal(getBookingCount(), 0);
    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(event.available_seats, 2);
  });

  test('returns 409 and preserves state when the event has started', async () => {
    const eventId = insertEvent({
      dateTime: new Date(Date.now() - 86400000).toISOString(),
      availableSeats: 10,
    });

    const response = await bookingRequest(eventId)
      .send({ quantity: 2 });

    assert.equal(response.status, 409);
    assert.equal(getBookingCount(), 0);
    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(event.available_seats, 10);
  });
});

describe('GET /api/bookings/me', () => {
  test('allows an authenticated customer to retrieve their bookings', async () => {
    const eventId = insertEvent();
    insertBooking({ eventId });

    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.bookings.length, 1);
  });

  test('returns booking details with associated event information', async () => {
    const eventId = insertEvent({
      ticketPrice: 1250,
      availableSeats: 8,
    });
    const bookingId = insertBooking({
      eventId,
      quantity: 2,
      unitPriceSnapshot: 1250,
      totalPrice: 2500,
      bookedAt: '2026-12-02T11:30:00.000Z',
    });

    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.equal(response.status, 200);
    const booking = response.body.bookings[0];
    assert.equal(booking.id, bookingId);
    assert.equal(booking.user_id, customerId);
    assert.equal(booking.event_id, eventId);
    assert.equal(booking.quantity, 2);
    assert.equal(booking.unit_price_snapshot, 1250);
    assert.equal(booking.total_price, 2500);
    assert.equal(booking.status, 'confirmed');
    assert.equal(booking.booked_at, '2026-12-02T11:30:00.000Z');
    assert.equal(booking.event.id, eventId);
    assert.equal(booking.event.name, 'Booking Conference');
    assert.equal(booking.event.venue, 'Convention Center');
    assert.equal(booking.event.category, 'Technology');
    assert.equal(booking.event.ticket_price, 1250);
  });

  test('returns multiple bookings newest first', async () => {
    const firstEventId = insertEvent();
    const secondEventId = insertEvent();
    const thirdEventId = insertEvent();
    const oldestBookingId = insertBooking({
      eventId: firstEventId,
      bookedAt: '2026-12-01T10:00:00.000Z',
    });
    const newestBookingId = insertBooking({
      eventId: secondEventId,
      bookedAt: '2026-12-03T10:00:00.000Z',
    });
    const middleBookingId = insertBooking({
      eventId: thirdEventId,
      bookedAt: '2026-12-02T10:00:00.000Z',
    });

    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.equal(response.status, 200);
    assert.deepEqual(
      response.body.bookings.map((booking) => booking.id),
      [newestBookingId, middleBookingId, oldestBookingId]
    );
  });

  test('includes both confirmed and cancelled bookings', async () => {
    const confirmedEventId = insertEvent();
    const cancelledEventId = insertEvent();
    insertBooking({
      eventId: confirmedEventId,
      status: 'confirmed',
      bookedAt: '2026-12-01T10:00:00.000Z',
    });
    insertBooking({
      eventId: cancelledEventId,
      status: 'cancelled',
      bookedAt: '2026-12-02T10:00:00.000Z',
    });

    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.equal(response.status, 200);
    assert.deepEqual(
      response.body.bookings.map((booking) => booking.status).sort(),
      ['cancelled', 'confirmed']
    );
  });

  test('returns an empty array when the customer has no bookings', async () => {
    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.bookings, []);
  });

  test('rejects an unauthenticated request', async () => {
    const response = await request(app)
      .get('/api/bookings/me');

    assert.equal(response.status, 401);
  });

  test('rejects an administrator request', async () => {
    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(response.status, 403);
  });

  test('does not return another customer bookings', async () => {
    const otherCustomer = db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `).run(
      'Other Customer',
      'other-booking-customer@example.com',
      'test-password-hash',
      'customer'
    );
    const eventId = insertEvent();
    insertBooking({
      userId: otherCustomer.lastInsertRowid,
      eventId,
    });

    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.bookings, []);
  });

  test('retrieves booking history persisted in SQLite', async () => {
    const eventId = insertEvent();
    const bookingId = insertBooking({
      eventId,
      quantity: 3,
      totalPrice: 150000,
      bookedAt: '2026-12-04T10:00:00.000Z',
    });

    const savedBooking = db.prepare(
      'SELECT id, user_id, event_id FROM bookings WHERE id = ?'
    ).get(bookingId);
    assert.deepEqual(savedBooking, {
      id: bookingId,
      user_id: customerId,
      event_id: eventId,
    });

    const response = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${customerToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.bookings[0].id, bookingId);
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  test('allows a customer to cancel their own confirmed booking', async () => {
    const { bookingId } = createBookingRecord();

    const response = await cancellationRequest(bookingId).send();

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
  });

  test('changes the booking status to cancelled', async () => {
    const { bookingId } = createBookingRecord();

    const response = await cancellationRequest(bookingId).send();

    assert.equal(response.status, 200);
    const booking = db.prepare(
      'SELECT status FROM bookings WHERE id = ?'
    ).get(bookingId);
    assert.equal(booking.status, 'cancelled');
  });

  test('restores available seats by the original booking quantity', async () => {
    const { bookingId, eventId } = createBookingRecord({
      quantity: 4,
      availableSeats: 6,
    });

    const response = await cancellationRequest(bookingId).send();

    assert.equal(response.status, 200);
    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(event.available_seats, 10);
  });

  test('rejects an unauthenticated cancellation request', async () => {
    const { bookingId } = createBookingRecord();

    const response = await cancellationRequest(bookingId, null).send();

    assert.equal(response.status, 401);
  });

  test('rejects an administrator cancellation request', async () => {
    const { bookingId } = createBookingRecord();

    const response = await cancellationRequest(bookingId, adminToken).send();

    assert.equal(response.status, 403);
  });

  test('does not allow a customer to cancel another customer booking', async () => {
    const otherCustomer = db.prepare(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `).run(
      'Other Customer',
      'other-cancellation-customer@example.com',
      'test-password-hash',
      'customer'
    );
    const { bookingId, eventId } = createBookingRecord({
      userId: otherCustomer.lastInsertRowid,
    });

    const response = await cancellationRequest(bookingId).send();

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    const booking = db.prepare(
      'SELECT status FROM bookings WHERE id = ?'
    ).get(bookingId);
    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(booking.status, 'confirmed');
    assert.equal(event.available_seats, 7);
  });

  test('returns 404 for a nonexistent booking', async () => {
    const response = await cancellationRequest(999999).send();

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
  });

  test('rejects invalid booking IDs', async () => {
    for (const bookingId of [
      'not-a-number',
      '0',
      '-1',
      '1.5',
      '9007199254740992',
    ]) {
      const response = await cancellationRequest(bookingId).send();

      assert.equal(response.status, 400, `booking ID: ${bookingId}`);
    }
  });

  test('does not cancel a booking that is already cancelled', async () => {
    const { bookingId, eventId } = createBookingRecord({
      availableSeats: 10,
      status: 'cancelled',
    });

    const response = await cancellationRequest(bookingId).send();

    assert.equal(response.status, 409);
    const booking = db.prepare(
      'SELECT status FROM bookings WHERE id = ?'
    ).get(bookingId);
    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(booking.status, 'cancelled');
    assert.equal(event.available_seats, 10);
  });

  test('does not cancel a booking after its event has started', async () => {
    const { bookingId, eventId } = createBookingRecord({
      availableSeats: 7,
      dateTime: new Date(Date.now() - 86400000).toISOString(),
    });

    const response = await cancellationRequest(bookingId).send();

    assert.equal(response.status, 409);
    const booking = db.prepare(
      'SELECT status FROM bookings WHERE id = ?'
    ).get(bookingId);
    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(booking.status, 'confirmed');
    assert.equal(event.available_seats, 7);
  });

  test('restores inventory only once when duplicate cancellation requests occur', async () => {
    const { bookingId, eventId } = createBookingRecord({
      quantity: 4,
      availableSeats: 6,
    });

    const responses = await Promise.all([
      cancellationRequest(bookingId).send(),
      cancellationRequest(bookingId).send(),
    ]);

    assert.equal(
      responses.filter((response) => response.status === 200).length,
      1
    );
    assert.equal(
      responses.filter((response) => response.status !== 200).length,
      1
    );

    const booking = db.prepare(
      'SELECT status FROM bookings WHERE id = ?'
    ).get(bookingId);
    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(booking.status, 'cancelled');
    assert.equal(event.available_seats, 10);
  });

  test('rolls back cancellation when inventory restoration fails', async () => {
    const { bookingId, eventId } = createBookingRecord();
    const availableSeatsBefore = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId).available_seats;

    db.exec(`
      CREATE TEMP TRIGGER fail_cancellation_inventory_update
      BEFORE UPDATE OF available_seats ON events
      BEGIN
        SELECT RAISE(ABORT, 'forced inventory restoration failure');
      END;
    `);

    try {
      const response = await cancellationRequest(bookingId).send();

      assert.equal(response.status, 500);
      const booking = db.prepare(
        'SELECT status FROM bookings WHERE id = ?'
      ).get(bookingId);
      const event = db.prepare(
        'SELECT available_seats FROM events WHERE id = ?'
      ).get(eventId);
      assert.equal(booking.status, 'confirmed');
      assert.equal(event.available_seats, availableSeatsBefore);
    } finally {
      db.exec('DROP TRIGGER IF EXISTS fail_cancellation_inventory_update');
    }
  });
});
