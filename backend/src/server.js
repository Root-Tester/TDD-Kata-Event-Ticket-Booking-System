import 'dotenv/config';
import app from './app.js';
import db from './database/init.js';
import { seedAdmin } from './database/seed.js';

const PORT = process.env.PORT || 4000;

try {
  const seedResult = await seedAdmin(db);
  if (seedResult.status === 'skipped_unconfigured') {
    console.warn(
      '[seed] ADMIN_EMAIL and ADMIN_PASSWORD not configured; skipping administrator seeding.'
    );
  } else if (seedResult.status === 'created') {
    console.log(`[seed] Seeded administrator account (${seedResult.user.email}).`);
  }
} catch (error) {
  console.error(`[seed] ${error.message}`);
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
