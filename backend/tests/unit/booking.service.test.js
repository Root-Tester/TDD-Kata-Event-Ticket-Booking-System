import { test, beforeEach, afterEach, describe } from 'node:test';
import assert from 'node:assert/strict';

import db from '../../src/database/init.js';
import { validateBookingQuantity } from '../../src/modules/events/event.validation.js';

const bookingServicePromise = import('../../src/modules/bookings/booking.service.js');

const insertUser = () => {
  return db.prepare(`
    INSERT INTO users (name, email, password_hash)
    VALUES (?, ?, ?)
  `).run(
    'Booking Customer',
    `booking-${Date.now()}-${Math.random()}@example.com`,
    'hashed_password'
  ).lastInsertRowid;
};

const insertEvent = ({
  dateTime = new Date(Date.now() + 7 * 86400000).toISOString(),
  ticketPrice = 50000,
  availableSeats = 100,
} = {}) => {
  return db.prepare(`
    INSERT INTO events (
      event_code, name, venue, category,
      date_time, ticket_price, available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    `EVT-${Date.now()}${Math.floor(Math.random() * 1000)}`,
    'Booking Conference',
    'Convention Center',
    'Technology',
    dateTime,
    ticketPrice,
    availableSeats
  ).lastInsertRowid;
};

beforeEach(() => {
  db.prepare('DELETE FROM bookings').run();
  db.prepare('DELETE FROM events').run();
  db.prepare('DELETE FROM users').run();
});

afterEach(() => {
  db.prepare('DROP TRIGGER IF EXISTS fail_booking_insert').run();
  db.prepare('DELETE FROM bookings').run();
  db.prepare('DELETE FROM events').run();
  db.prepare('DELETE FROM users').run();
});

describe('booking service', () => {
  test('should create a valid booking', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent();

    const booking = await createBooking(userId, eventId, 2);

    assert.equal(typeof booking.id, 'number');
    assert.equal(booking.quantity, 2);
    assert.equal(booking.user_id, userId);
    assert.equal(booking.event_id, eventId);
    assert.equal(booking.status, 'confirmed');
    assert.equal(typeof booking.booked_at, 'string');
    assert.ok(booking.booked_at.length > 0);
  });

  test('should deduct the requested quantity from available seats', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({ availableSeats: 100 });

    await createBooking(userId, eventId, 2);

    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(event.available_seats, 98);
  });

  test('should store the event current ticket price snapshot', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({ ticketPrice: 50000 });

    const booking = await createBooking(userId, eventId, 2);

    assert.equal(booking.unit_price_snapshot, 50000);
  });

  test('should calculate total price from quantity and ticket price', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({ ticketPrice: 50000 });

    const booking = await createBooking(userId, eventId, 3);

    assert.equal(booking.total_price, 150000);
  });

  test('should reject a missing event', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();

    await assert.rejects(
      () => createBooking(userId, 999999, 1),
      (error) => error.code === 'EVENT_NOT_FOUND'
    );
  });

  test('should reject a zero quantity', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent();

    assert.equal(validateBookingQuantity(0), false);
    await assert.rejects(
      () => createBooking(userId, eventId, 0),
      (error) => error.code === 'INVALID_QUANTITY'
    );
  });

  test('should reject negative, decimal, string, null, and unsafe quantities', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent();

    const invalidQuantities = [
      -1,
      1.5,
      '2',
      null,
      Number.MAX_SAFE_INTEGER + 1,
    ];

    for (const quantity of invalidQuantities) {
      assert.equal(validateBookingQuantity(quantity), false);
      await assert.rejects(
        () => createBooking(userId, eventId, quantity),
        (error) => error.code === 'INVALID_QUANTITY'
      );
    }
  });

  test('should reject insufficient available seats', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({ availableSeats: 2 });

    await assert.rejects(
      () => createBooking(userId, eventId, 3),
      (error) => error.code === 'INSUFFICIENT_SEATS'
    );
  });

  test('should reject a past event', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({
      dateTime: new Date(Date.now() - 86400000).toISOString(),
    });

    await assert.rejects(
      () => createBooking(userId, eventId, 1),
      (error) => error.code === 'EVENT_ALREADY_STARTED'
    );
  });

  test('should not reduce inventory after a failed booking', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({ availableSeats: 2 });

    await assert.rejects(
      () => createBooking(userId, eventId, 3),
      (error) => error.code === 'INSUFFICIENT_SEATS'
    );

    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(event.available_seats, 2);
  });

  test('should not create a booking after a failed booking', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({ availableSeats: 2 });

    await assert.rejects(
      () => createBooking(userId, eventId, 3),
      (error) => error.code === 'INSUFFICIENT_SEATS'
    );

    const bookingCount = db.prepare(
      'SELECT COUNT(*) AS count FROM bookings'
    ).get();
    assert.equal(bookingCount.count, 0);
  });

  test('should roll back inventory if booking creation fails', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({ availableSeats: 100 });

    db.exec(`
      CREATE TRIGGER fail_booking_insert
      BEFORE INSERT ON bookings
      BEGIN
        SELECT RAISE(ABORT, 'forced booking failure');
      END;
    `);

    await assert.rejects(
      () => createBooking(userId, eventId, 2),
      (error) => (
        error.code === 'SQLITE_CONSTRAINT_TRIGGER' &&
        error.message.includes('forced booking failure')
      )
    );

    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(event.available_seats, 100);

    const bookingCount = db.prepare(
      'SELECT COUNT(*) AS count FROM bookings'
    ).get();
    assert.equal(bookingCount.count, 0);
  });

  test('should reject a total price that exceeds MAX_SAFE_INTEGER', async () => {
    const { createBooking } = await bookingServicePromise;
    const userId = insertUser();
    const eventId = insertEvent({
      ticketPrice: Number.MAX_SAFE_INTEGER,
      availableSeats: 100,
    });

    await assert.rejects(
      () => createBooking(userId, eventId, 2),
      (error) => error.code === 'TOTAL_PRICE_OVERFLOW'
    );

    const event = db.prepare(
      'SELECT available_seats FROM events WHERE id = ?'
    ).get(eventId);
    assert.equal(event.available_seats, 100);

    const bookingCount = db.prepare(
      'SELECT COUNT(*) AS count FROM bookings'
    ).get();
    assert.equal(bookingCount.count, 0);
  });
});
