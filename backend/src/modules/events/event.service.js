import db from '../../database/init.js';
import { isRemoteDatabase } from '../../database/connection.js';
import { getRow, getRows, runStatement, withRemoteTransaction } from '../../database/query.js';
import { generateEventCode } from './event.validation.js';

const DEFAULT_MAX_EVENT_CODE_ATTEMPTS = 5;
const EVENT_POSTER_FIELDS = `
  events.organiser_id,
  poster.name AS poster_name,
  poster.email AS poster_email,
  poster.contact_number AS poster_contact_number,
  poster.organisation_name AS poster_organisation_name
`;
const EVENT_POSTER_JOIN = `
  LEFT JOIN users AS poster ON poster.id = events.organiser_id
`;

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

  if (isRemoteDatabase(db)) {
    return createRemoteEvent(db, event, { generateCode, maxAttempts, organiserId });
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
      available_seats,
      image_url,
      description
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        event.available_seats,
        event.image_url ?? null,
        event.description?.trim() || null
      );
    } catch (error) {
      if (isEventCodeUniqueViolation(error)) {
        continue;
      }

      throw error;
    }

    return db.prepare(`
      SELECT
        events.id,
        events.event_code,
        events.name,
        events.venue,
        events.category,
        events.date_time,
        ${EVENT_POSTER_FIELDS},
        events.ticket_price,
        events.available_seats,
        events.image_url,
        events.description,
        events.created_at,
        events.updated_at
      FROM events
      ${EVENT_POSTER_JOIN}
      WHERE events.id = ?
    `).get(result.lastInsertRowid);
  }

  throw new EventCodeGenerationError();
};

export const getUpcomingEvents = () => {
  return getRows(db, `
    SELECT
      events.id,
      events.event_code,
      events.name,
      events.venue,
      events.category,
      events.date_time,
      ${EVENT_POSTER_FIELDS},
      events.ticket_price,
      events.available_seats,
      events.image_url,
      events.description
    FROM events
    ${EVENT_POSTER_JOIN}
    WHERE events.moderation_status = 'published' AND julianday(events.date_time) > julianday(?)
    ORDER BY julianday(events.date_time) ASC
  `, new Date().toISOString());
};

export const getAllEvents = () => {
  return getRows(db, `
    SELECT
      events.id,
      events.event_code,
      events.name,
      events.venue,
      events.category,
      events.date_time,
      ${EVENT_POSTER_FIELDS},
      events.ticket_price,
      events.available_seats,
      events.image_url,
      events.description,
      events.moderation_status
    FROM events
    ${EVENT_POSTER_JOIN}
    ORDER BY julianday(events.date_time) ASC
  `);
};

export const getOrganiserEvents = (organiserId) => {
  return getRows(db, `
    SELECT
      events.id,
      events.event_code,
      events.name,
      events.venue,
      events.category,
      events.date_time,
      ${EVENT_POSTER_FIELDS},
      events.ticket_price,
      events.available_seats,
      events.image_url,
      events.description,
      events.moderation_status
    FROM events
    ${EVENT_POSTER_JOIN}
    WHERE events.organiser_id = ?
    ORDER BY julianday(events.date_time) ASC
  `, organiserId);
};

export const searchEvents = (filters) => {
  const conditions = ["events.moderation_status = 'published'", 'julianday(events.date_time) > julianday(?)'];
  const parameters = [new Date().toISOString()];

  if (filters.name) {
    conditions.push("LOWER(events.name) LIKE LOWER(?) ESCAPE '\\'");
    parameters.push(`%${filters.name}%`);
  }

  if (filters.venue) {
    conditions.push("LOWER(events.venue) LIKE LOWER(?) ESCAPE '\\'");
    parameters.push(`%${filters.venue}%`);
  }

  if (filters.category) {
    conditions.push("LOWER(events.category) LIKE LOWER(?) ESCAPE '\\'");
    parameters.push(`%${filters.category}%`);
  }

  if (filters.dateFrom) {
    conditions.push('julianday(events.date_time) >= julianday(?)');
    parameters.push(filters.dateFrom);
  }

  if (filters.dateTo) {
    conditions.push('julianday(events.date_time) < julianday(?)');
    const nextDay = new Date(`${filters.dateTo}T00:00:00Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    parameters.push(nextDay.toISOString());
  }

  if (filters.minPrice !== undefined) {
    conditions.push('events.ticket_price >= ?');
    parameters.push(filters.minPrice);
  }

  if (filters.maxPrice !== undefined) {
    conditions.push('events.ticket_price <= ?');
    parameters.push(filters.maxPrice);
  }

  return getRows(db, `
    SELECT
      events.id,
      events.event_code,
      events.name,
      events.venue,
      events.category,
      events.date_time,
      ${EVENT_POSTER_FIELDS},
      events.ticket_price,
      events.available_seats,
      events.image_url,
      events.description
    FROM events
    ${EVENT_POSTER_JOIN}
    WHERE ${conditions.join(' AND ')}
    ORDER BY julianday(events.date_time) ASC
  `, ...parameters);
};

export const getEventById = (id) => {
  return getRow(db, `
    SELECT
      events.id,
      events.event_code,
      events.name,
      events.venue,
      events.category,
      events.date_time,
      ${EVENT_POSTER_FIELDS},
      events.ticket_price,
      events.available_seats,
      events.image_url,
      events.description,
      events.moderation_status
    FROM events
    ${EVENT_POSTER_JOIN}
    WHERE events.id = ?
  `, id);
};

export const updateEvent = (
  id,
  event,
  { organiserId = null, restrictToOwner = false } = {}
) => {
  if (isRemoteDatabase(db)) {
    return updateRemoteEvent(db, id, event, { organiserId, restrictToOwner });
  }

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
        image_url = CASE WHEN ? = 1 THEN ? ELSE image_url END,
        description = CASE WHEN ? = 1 THEN ? ELSE description END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      event.name.trim(),
      event.venue.trim(),
      event.category.trim(),
      event.date_time,
      event.ticket_price,
      event.available_seats,
      Object.prototype.hasOwnProperty.call(event, 'image_url') ? 1 : 0,
      event.image_url ?? null,
      Object.prototype.hasOwnProperty.call(event, 'description') ? 1 : 0,
      event.description?.trim() || null,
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
  if (isRemoteDatabase(db)) {
    return deleteRemoteEvent(db, id, { organiserId, restrictToOwner });
  }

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
  if (isRemoteDatabase(db)) {
    return addRemoteSeats(db, id, seatsToAdd, { organiserId, restrictToOwner });
  }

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

const createRemoteEvent = async (
  database,
  event,
  { generateCode, maxAttempts, organiserId }
) => {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await runStatement(database, `
        INSERT INTO events (
          event_code, name, venue, category, date_time, organiser_id,
          ticket_price, available_seats, image_url, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      generateCode(), event.name.trim(), event.venue.trim(),
      event.category.trim(), event.date_time, organiserId,
      event.ticket_price, event.available_seats, event.image_url ?? null,
      event.description?.trim() || null);

      return getEventById(result.lastInsertRowid);
    } catch (error) {
      if (isEventCodeUniqueViolation(error)) continue;
      throw error;
    }
  }
  throw new EventCodeGenerationError();
};

const updateRemoteEvent = async (database, id, event, { organiserId, restrictToOwner }) => {
  const result = await withRemoteTransaction(database, async (transaction) => {
    const existing = await getRow(transaction, `
      SELECT date_time, organiser_id FROM events WHERE id = ?
    `, id);
    if (!existing) return { status: 'not_found' };
    if (restrictToOwner && existing.organiser_id !== organiserId) {
      return { status: 'forbidden' };
    }
    if (Date.parse(existing.date_time) <= Date.now()) return { status: 'started' };

    await runStatement(transaction, `
      UPDATE events SET
        name = ?, venue = ?, category = ?, date_time = ?, ticket_price = ?,
        available_seats = ?,
        image_url = CASE WHEN ? = 1 THEN ? ELSE image_url END,
        description = CASE WHEN ? = 1 THEN ? ELSE description END,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `,
    event.name.trim(), event.venue.trim(), event.category.trim(),
    event.date_time, event.ticket_price, event.available_seats,
    Object.prototype.hasOwnProperty.call(event, 'image_url') ? 1 : 0,
    event.image_url ?? null,
    Object.prototype.hasOwnProperty.call(event, 'description') ? 1 : 0,
    event.description?.trim() || null,
    id);

    return { status: 'updated' };
  });
  if (result.status === 'updated') result.event = await getEventById(id);
  return result;
};

const deleteRemoteEvent = async (database, id, { organiserId, restrictToOwner }) => {
  try {
    if (restrictToOwner) {
      const existing = await getRow(database,
        'SELECT organiser_id FROM events WHERE id = ?', id);
      if (!existing) return false;
      if (existing.organiser_id !== organiserId) throw new EventOwnershipError();
    }
    const result = await runStatement(database, 'DELETE FROM events WHERE id = ?', id);
    return result.changes > 0;
  } catch (error) {
    if (error.code?.includes('FOREIGNKEY') || /foreign key constraint failed/i.test(error.message ?? '')) {
      throw new EventHasBookingsError();
    }
    throw error;
  }
};

const addRemoteSeats = async (database, id, seatsToAdd, { organiserId, restrictToOwner }) => {
  const result = await withRemoteTransaction(database, async (transaction) => {
    const event = await getRow(transaction, `
      SELECT available_seats, date_time, organiser_id FROM events WHERE id = ?
    `, id);
    if (!event) return { status: 'not_found' };
    if (restrictToOwner && event.organiser_id !== organiserId) {
      return { status: 'forbidden' };
    }
    if (Date.parse(event.date_time) <= Date.now()) return { status: 'started' };
    if (seatsToAdd > Number.MAX_SAFE_INTEGER - event.available_seats) {
      return { status: 'overflow' };
    }
    const result = await runStatement(transaction, `
      UPDATE events
      SET available_seats = available_seats + ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND typeof(available_seats) = 'integer'
        AND available_seats >= 0 AND available_seats <= ? - ?
    `, seatsToAdd, id, Number.MAX_SAFE_INTEGER, seatsToAdd);
    if (result.changes === 0) return { status: 'overflow' };
    return { status: 'success' };
  });
  if (result.status === 'success') result.event = await getEventById(id);
  return result;
};
