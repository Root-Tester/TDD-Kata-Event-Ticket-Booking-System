import db from './connection.js';
import { createUsersTable } from './schema.js';

createUsersTable(db);

export default db;