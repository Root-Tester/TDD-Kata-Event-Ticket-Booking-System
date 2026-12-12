import db from './connection.js';
import {
  createBookingsTable,
  createEventsTable,
  createRefreshTokensTable,
  createUsersTable,
} from './schema.js';

createUsersTable(db);
createEventsTable(db);
createBookingsTable(db);
createRefreshTokensTable(db);

export default db;