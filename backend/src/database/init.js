import db from './connection.js';
import {
  createBookingsTable,
  createEventsTable,
  createModerationTables,
  createRefreshTokensTable,
  createUsersTable,
} from './schema.js';

createUsersTable(db);
createEventsTable(db);
createModerationTables(db);
createBookingsTable(db);
createRefreshTokensTable(db);

export default db;
