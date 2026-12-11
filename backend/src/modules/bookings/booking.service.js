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
