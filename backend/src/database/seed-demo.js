import 'dotenv/config';
import db from './init.js';
import { isRemoteDatabase } from './connection.js';
import { seedAdmin, seedDemoEvent } from './seed.js';

if (process.env.NODE_ENV === 'production') {
  console.error('[seed-demo] Refusing to seed demo event in production.');
  process.exit(1);
}

if (isRemoteDatabase(db)) {
  console.error('[seed-demo] Refusing to add demo data to the shared remote database.');
  process.exit(1);
}

const adminResult = await seedAdmin(db);
if (adminResult.status === 'created') {
  console.log(`[seed-demo] Seeded administrator account (${adminResult.user.email}).`);
}

const eventResult = await seedDemoEvent(db);
console.log(
  `[seed-demo] Sample event status: ${eventResult.status} (${eventResult.event?.event_code ?? 'none'}).`
);
