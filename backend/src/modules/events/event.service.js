import db from '../../database/init.js';

export class DuplicateEventCodeError extends Error {
  constructor() {
    super('Event code is already registered');
    this.name = 'DuplicateEventCodeError';
  }
}

export class EventHasBookingsError extends Error {
  constructor() {
    super('Event has associated bookings');
    this.name = 'EventHasBookingsError';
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

export const searchEvents = (filters) => {
  const conditions = ['julianday(date_time) > julianday(?)'];
  const parameters = [new Date().toISOString()];

  if (filters.name) {
    conditions.push("LOWER(name) LIKE LOWER(?) ESCAPE '\\'");
    parameters.push(`%${filters.name}%`);
  }

  if (filters.venue) {
    conditions.push("LOWER(venue) LIKE LOWER(?) ESCAPE '\\'");
    parameters.push(`%${filters.venue}%`);
  }

  if (filters.category) {
    conditions.push("LOWER(category) LIKE LOWER(?) ESCAPE '\\'");
    parameters.push(`%${filters.category}%`);
  }

  if (filters.dateFrom) {
    conditions.push('julianday(date_time) >= julianday(?)');
    parameters.push(filters.dateFrom);
  }

  if (filters.dateTo) {
    conditions.push('julianday(date_time) < julianday(?)');
    const nextDay = new Date(`${filters.dateTo}T00:00:00Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    parameters.push(nextDay.toISOString());
  }

  if (filters.minPrice !== undefined) {
    conditions.push('ticket_price >= ?');
    parameters.push(filters.minPrice);
  }

  if (filters.maxPrice !== undefined) {
    conditions.push('ticket_price <= ?');
    parameters.push(filters.maxPrice);
  }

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
    WHERE ${conditions.join(' AND ')}
    ORDER BY julianday(date_time) ASC
  `).all(...parameters);
};

export const getEventById = (id) => {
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
    WHERE id = ?
  `).get(id);
};

export const updateEvent = (id, event) => {
  try {
    const result = db.prepare(`
      UPDATE events
      SET
        event_code = ?,
        name = ?,
        venue = ?,
        category = ?,
        date_time = ?,
        ticket_price = ?,
        available_seats = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      event.event_code.trim(),
      event.name.trim(),
      event.venue.trim(),
      event.category.trim(),
      event.date_time,
      event.ticket_price,
      event.available_seats,
      id
    );

    if (result.changes === 0) {
      return null;
    }

    return getEventById(id);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new DuplicateEventCodeError();
    }

    throw error;
  }
};

export const deleteEvent = (id) => {
  try {
    const result = db.prepare(`
      DELETE FROM events
      WHERE id = ?
    `).run(id);

    return result.changes > 0;
  } catch (error) {
    const isForeignKeyConstraint =
      error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' ||
      (
        error.code === 'SQLITE_CONSTRAINT_TRIGGER' &&
        error.message?.includes('FOREIGN KEY constraint failed')
      );

    if (isForeignKeyConstraint) {
      throw new EventHasBookingsError();
    }

    throw error;
  }
};

export const addSeatsToEvent = (id, seatsToAdd) => {
  const addSeats = db.transaction(() => {
    const event = db.prepare(`
      SELECT available_seats
      FROM events
      WHERE id = ?
    `).get(id);

    if (!event) {
      return { status: 'not_found' };
    }

    if (
      seatsToAdd > Number.MAX_SAFE_INTEGER - event.available_seats
    ) {
      return { status: 'overflow' };
    }

    const result = db.prepare(`
      UPDATE events
      SET
        available_seats = available_seats + ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND typeof(available_seats) = 'integer'
        AND available_seats >= 0
        AND available_seats <= ? - ?
    `).run(
      seatsToAdd,
      id,
      Number.MAX_SAFE_INTEGER,
      seatsToAdd
    );

    if (result.changes === 0) {
      return { status: 'overflow' };
    }

    return {
      status: 'success',
      event: getEventById(id),
    };
  });

  return addSeats();
};
