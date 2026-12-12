import db from '../../database/init.js';
import { generateEventCode } from './event.validation.js';

const DEFAULT_MAX_EVENT_CODE_ATTEMPTS = 5;

export class EventCodeGenerationError extends Error {
  constructor() {
    super('Unable to generate a unique event code');
    this.name = 'EventCodeGenerationError';
  }
}

export class EventHasBookingsError extends Error {
  constructor() {
    super('Event has associated bookings');
    this.name = 'EventHasBookingsError';
  }
}

export class EventOwnershipError extends Error {
  constructor() {
    super('Event is not owned by this organiser');
    this.name = 'EventOwnershipError';
  }
}

export const isEventCodeUniqueViolation = (error) =>
  Boolean(error) &&
  error.code === 'SQLITE_CONSTRAINT_UNIQUE' &&
  typeof error.message === 'string' &&
  error.message.includes('events.event_code');

export const createEvent = (
  event,
  {
    generateCode = generateEventCode,
    maxAttempts = DEFAULT_MAX_EVENT_CODE_ATTEMPTS,
    organiserId = null,
  } = {}
) => {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a positive integer');
  }

  const insertEvent = db.prepare(`
    INSERT INTO events (
      event_code,
      name,
      venue,
      category,
      date_time,
      organiser_id,
      ticket_price,
      available_seats
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let result;

    try {
      result = insertEvent.run(
        generateCode(),
        event.name.trim(),
        event.venue.trim(),
        event.category.trim(),
        event.date_time,
        organiserId,
        event.ticket_price,
        event.available_seats
      );
    } catch (error) {
      if (isEventCodeUniqueViolation(error)) {
        continue;
      }

      throw error;
    }

    return db.prepare(`
      SELECT
        id,
        event_code,
        name,
        venue,
        category,
        date_time,
        organiser_id,
        ticket_price,
        available_seats,
        created_at,
        updated_at
      FROM events
      WHERE id = ?
    `).get(result.lastInsertRowid);
  }

  throw new EventCodeGenerationError();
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

export const getAllEvents = () => {
  return db.prepare(`
    SELECT
      id,
      event_code,
      name,
      venue,
      category,
      date_time,
      organiser_id,
      ticket_price,
      available_seats
    FROM events
    ORDER BY julianday(date_time) ASC
  `).all();
};

export const getOrganiserEvents = (organiserId) => {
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
      organiser_id
    FROM events
    WHERE organiser_id = ?
    ORDER BY julianday(date_time) ASC
  `).all(organiserId);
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
      organiser_id,
      ticket_price,
      available_seats
    FROM events
    WHERE id = ?
  `).get(id);
};

export const updateEvent = (
  id,
  event,
  { organiserId = null, restrictToOwner = false } = {}
) => {
  const update = db.transaction(() => {
    const existing = db.prepare(`
      SELECT date_time, organiser_id
      FROM events
      WHERE id = ?
    `).get(id);

    if (!existing) {
      return { status: 'not_found' };
    }

    if (
      restrictToOwner &&
      existing.organiser_id !== organiserId
    ) {
      return { status: 'forbidden' };
    }

    if (Date.parse(existing.date_time) <= Date.now()) {
      return { status: 'started' };
    }

    db.prepare(`
      UPDATE events
      SET
        name = ?,
        venue = ?,
        category = ?,
        date_time = ?,
        ticket_price = ?,
        available_seats = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      event.name.trim(),
      event.venue.trim(),
      event.category.trim(),
      event.date_time,
      event.ticket_price,
      event.available_seats,
      id
    );

    return { status: 'updated', event: getEventById(id) };
  });

  return update();
};

export const deleteEvent = (
  id,
  { organiserId = null, restrictToOwner = false } = {}
) => {
  try {
    if (restrictToOwner) {
      const existing = db.prepare(`
        SELECT organiser_id
        FROM events
        WHERE id = ?
      `).get(id);
      if (!existing) return false;
      if (existing.organiser_id !== organiserId) {
        throw new EventOwnershipError();
      }
    }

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

export const addSeatsToEvent = (
  id,
  seatsToAdd,
  { organiserId = null, restrictToOwner = false } = {}
) => {
  const addSeats = db.transaction(() => {
    const event = db.prepare(`
      SELECT available_seats, date_time, organiser_id
      FROM events
      WHERE id = ?
    `).get(id);

    if (!event) {
      return { status: 'not_found' };
    }

    if (
      restrictToOwner &&
      event.organiser_id !== organiserId
    ) {
      return { status: 'forbidden' };
    }

    if (Date.parse(event.date_time) <= Date.now()) {
      return { status: 'started' };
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
