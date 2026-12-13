import db, { isRemoteDatabase } from './connection.js';
import { initializeRemoteSchema } from './remote-schema.js';
import {
  createBookingsTable,
  createEventsTable,
  createModerationTables,
  createRefreshTokensTable,
  createUsersTable,
} from './schema.js';

if (isRemoteDatabase(db)) {
  await initializeRemoteSchema(db);
} else {
  createUsersTable(db);
  createEventsTable(db);
  createModerationTables(db);
  createBookingsTable(db);
  createRefreshTokensTable(db);
}

export default db;
