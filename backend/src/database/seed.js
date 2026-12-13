import db from './init.js';
import { hashPassword } from '../modules/auth/auth.service.js';
import { getRow, runStatement, isUniqueConstraintError } from './query.js';

export class AdminSeedConflictError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AdminSeedConflictError';
  }
}

const DEFAULT_ADMIN_NAME = 'Platform Administrator';
const USER_PUBLIC_COLUMNS = 'id, name, email, role, created_at';
const EVENT_PUBLIC_COLUMNS =
  'id, event_code, name, venue, category, date_time, ticket_price, available_seats';

const DEMO_EVENT = {
  event_code: 'EVT-DEM27EVT9A',
  name: '[Sample] Incubyte Live Tech Summit',
  venue: 'Grand Convention Hall, Bengaluru',
  category: 'Conference',
  ticket_price: 49900,
  available_seats: 120,
};

const getFutureEventIso = (daysAhead = 60) => {
  const date = new Date(Date.now() + daysAhead * 86400000);
  date.setUTCHours(14, 30, 0, 0);
  return date.toISOString();
};

/**
 * Idempotently seeds the system administrator account from environment variables.
 */
export const seedAdmin = async (database = db, config = {}) => {
  const rawEmail = config.email ?? process.env.ADMIN_EMAIL ?? '';
  const rawPassword = config.password ?? process.env.ADMIN_PASSWORD ?? '';
  const rawName = config.name ?? process.env.ADMIN_NAME ?? DEFAULT_ADMIN_NAME;

  const hasEmail = typeof rawEmail === 'string' && rawEmail.trim().length > 0;
  const hasPassword = typeof rawPassword === 'string' && rawPassword.length > 0;

  if (!hasEmail && !hasPassword) {
    if (config.required) {
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required');
    }
    return { status: 'skipped_unconfigured' };
  }

  if (!hasEmail || !hasPassword) {
    throw new Error('Both ADMIN_EMAIL and ADMIN_PASSWORD environment variables must be set');
  }

  const name =
    typeof rawName === 'string' && rawName.trim().length > 0
      ? rawName.trim()
      : DEFAULT_ADMIN_NAME;
  const email = rawEmail.trim().toLowerCase();
  const password = rawPassword;
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (
    name.length < 1 ||
    !validEmail ||
    password.length < 8
  ) {
    throw new Error('Invalid administrator seed configuration: check ADMIN_EMAIL and ADMIN_PASSWORD');
  }

  const existing = await getRow(
    database,
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE email = ?`,
    email
  );

  if (existing) {
    if (!['admin', 'platform_admin'].includes(existing.role)) {
      throw new AdminSeedConflictError(
        `Cannot seed administrator: existing account for ${email} has role "${existing.role}"`
      );
    }
    if (existing.role === 'admin') {
      await runStatement(database, `
        UPDATE users
        SET role = 'platform_admin'
        WHERE id = ?
      `, existing.id);
      existing.role = 'platform_admin';
    }
    return { status: 'already_exists', user: existing };
  }

  const passwordHash = await hashPassword(password);
  let result;
  try {
    result = await runStatement(
      database,
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'platform_admin')`,
      name,
      email,
      passwordHash
    );
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    const concurrentlyCreated = await getRow(
      database,
      `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE email = ?`,
      email
    );
    if (concurrentlyCreated && ['admin', 'platform_admin'].includes(concurrentlyCreated.role)) {
      return { status: 'already_exists', user: concurrentlyCreated };
    }
    throw new AdminSeedConflictError(
      `Cannot seed administrator: existing account for ${email} has a different role`
    );
  }

  const created = await getRow(
    database,
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ?`,
    result.lastInsertRowid
  );

  return { status: 'created', user: created };
};

/**
 * Safely seeds a single clearly identified demo event outside production.
 */
export const seedDemoEvent = async (database = db, options = {}) => {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV;
  if (nodeEnv === 'production') {
    return { status: 'skipped_production' };
  }

  const existing = await getRow(
    database,
    `SELECT ${EVENT_PUBLIC_COLUMNS} FROM events WHERE event_code = ?`,
    DEMO_EVENT.event_code
  );

  if (existing) {
    return { status: 'already_exists', event: existing };
  }

  const dateTime = getFutureEventIso(60);
  const result = await runStatement(
    database,
    `INSERT INTO events (event_code, name, venue, category, date_time, ticket_price, available_seats)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
      DEMO_EVENT.event_code,
      DEMO_EVENT.name,
      DEMO_EVENT.venue,
      DEMO_EVENT.category,
      dateTime,
      DEMO_EVENT.ticket_price,
      DEMO_EVENT.available_seats
  );

  const created = await getRow(
    database,
    `SELECT ${EVENT_PUBLIC_COLUMNS} FROM events WHERE id = ?`,
    result.lastInsertRowid
  );

  return { status: 'created', event: created };
};
