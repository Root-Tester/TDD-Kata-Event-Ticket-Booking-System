import db from './connection.js';
import {
  createBookingsTable,
  createEventsTable,
  createUsersTable,
} from './schema.js';

createUsersTable(db);
createEventsTable(db);
createBookingsTable(db);

export default db;