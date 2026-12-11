import db from '../../database/init.js';

export class DuplicateEventCodeError extends Error {
  constructor() {
    super('Event code is already registered');
    this.name = 'DuplicateEventCodeError';
  }
}

export const createEvent = (event) => {
  try {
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
      event.event_code,
      event.name.trim(),
      event.venue.trim(),
      event.category.trim(),
      event.date_time,
      event.ticket_price,
      event.available_seats
    );

    return db.prepare(`
      SELECT
        id,
        event_code,
        name,
        venue,
        category,
        date_time,
        ticket_price,
        available_seats,
        created_at,
        updated_at
      FROM events
      WHERE id = ?
    `).get(result.lastInsertRowid);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new DuplicateEventCodeError();
    }

    throw error;
  }
};

export const getUpcomingEvents = () => {
  return db.prepare(`
    SELECT
      id,
      event_code,
      name,
      venue,
      category,
      date_time,
      ticket_price,
      available_seats
    FROM events
    WHERE julianday(date_time) > julianday(?)
    ORDER BY julianday(date_time) ASC
  `).all(new Date().toISOString());
};
