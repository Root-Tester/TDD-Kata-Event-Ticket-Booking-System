import db from '../../database/init.js';
import { validateBookingQuantity } from '../events/event.validation.js';

const createBookingError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  return error;
};

export const createBooking = async (userId, eventId, quantity) => {
  if (!validateBookingQuantity(quantity)) {
    throw createBookingError('INVALID_QUANTITY', 'Booking quantity is invalid');
  }

  const createBookingTransaction = db.transaction(() => {
    const event = db.prepare(`
      SELECT date_time, ticket_price, available_seats
      FROM events
      WHERE id = ?
    `).get(eventId);

    if (!event) {
      throw createBookingError('EVENT_NOT_FOUND', 'Event was not found');
    }

    const eventTimestamp = Date.parse(event.date_time);
    if (!Number.isFinite(eventTimestamp) || eventTimestamp <= Date.now()) {
      throw createBookingError(
        'EVENT_ALREADY_STARTED',
        'Event has already started'
      );
    }

    const totalPrice = event.ticket_price * quantity;
    if (!Number.isSafeInteger(totalPrice)) {
      throw createBookingError(
        'TOTAL_PRICE_OVERFLOW',
        'Booking total exceeds the supported range'
      );
    }

    const updateResult = db.prepare(`
      UPDATE events
      SET available_seats = available_seats - ?
      WHERE id = ?
        AND available_seats >= ?
    `).run(quantity, eventId, quantity);

    if (updateResult.changes === 0) {
      throw createBookingError(
        'INSUFFICIENT_SEATS',
        'Not enough available seats'
      );
    }

    const insertResult = db.prepare(`
      INSERT INTO bookings (
        user_id,
        event_id,
        quantity,
        unit_price_snapshot,
        total_price,
        status
      )
      VALUES (?, ?, ?, ?, ?, 'confirmed')
    `).run(
      userId,
      eventId,
      quantity,
      event.ticket_price,
      totalPrice
    );

    return db.prepare(`
      SELECT *
      FROM bookings
      WHERE id = ?
    `).get(insertResult.lastInsertRowid);
  });

  return createBookingTransaction.immediate();
};

export const getBookingsForUser = (userId) => {
  const rows = db.prepare(`
    SELECT
      b.id,
      b.user_id,
      b.event_id,
      b.quantity,
      b.unit_price_snapshot,
      b.total_price,
      b.booked_at,
      b.status,
      e.id AS details_event_id,
      e.event_code AS details_event_code,
      e.name AS details_event_name,
      e.venue AS details_event_venue,
      e.category AS details_event_category,
      e.date_time AS details_event_date_time,
      e.ticket_price AS details_event_ticket_price,
      e.available_seats AS details_event_available_seats
    FROM bookings AS b
    JOIN events AS e ON e.id = b.event_id
    WHERE b.user_id = ?
    ORDER BY b.booked_at DESC, b.id DESC
  `).all(userId);

  return rows.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    event_id: row.event_id,
    quantity: row.quantity,
    unit_price_snapshot: row.unit_price_snapshot,
    total_price: row.total_price,
    booked_at: row.booked_at,
    status: row.status,
    event: {
      id: row.details_event_id,
      event_code: row.details_event_code,
      name: row.details_event_name,
      venue: row.details_event_venue,
      category: row.details_event_category,
      date_time: row.details_event_date_time,
      ticket_price: row.details_event_ticket_price,
      available_seats: row.details_event_available_seats,
    },
  }));
};
