import db from './connection.js';
import { createEventsTable, createUsersTable } from './schema.js';

createUsersTable(db);
createEventsTable(db);

export default db;