const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer'
      CHECK (role IN ('customer', 'organiser', 'admin', 'platform_admin')),
    contact_number TEXT,
    organisation_name TEXT,
    organisation_description TEXT,
    organisation_location TEXT,
    organisation_website TEXT,
    administrative_designation TEXT,
    profile_image TEXT,
    admin_approved INTEGER NOT NULL DEFAULT 1 CHECK (admin_approved IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    venue TEXT NOT NULL,
    category TEXT NOT NULL,
    date_time TEXT NOT NULL,
    organiser_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
    ticket_price INTEGER NOT NULL
      CHECK (typeof(ticket_price) = 'integer' AND ticket_price >= 0),
    available_seats INTEGER NOT NULL
      CHECK (typeof(available_seats) = 'integer' AND available_seats >= 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    moderation_status TEXT NOT NULL DEFAULT 'published',
    image_url TEXT,
    description TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS event_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open'
      CHECK (status IN ('open', 'reviewed', 'dismissed')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL
      CHECK (typeof(quantity) = 'integer' AND quantity >= 1),
    unit_price_snapshot INTEGER NOT NULL
      CHECK (typeof(unit_price_snapshot) = 'integer' AND unit_price_snapshot >= 0),
    total_price INTEGER NOT NULL
      CHECK (typeof(total_price) = 'integer' AND total_price >= 0),
    booked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL DEFAULT 'confirmed'
      CHECK (status IN ('confirmed', 'cancelled'))
  )`,
  `CREATE TABLE IF NOT EXISTS refresh_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    family_id TEXT NOT NULL CHECK (length(trim(family_id)) > 0),
    token_hash TEXT NOT NULL UNIQUE CHECK (length(trim(token_hash)) > 0),
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    used_at TEXT DEFAULT NULL,
    revoked_at TEXT DEFAULT NULL
  )`,
];

export const initializeRemoteSchema = async (database) => {
  await database.execute('PRAGMA foreign_keys = ON');
  for (const statement of schemaStatements) {
    await database.execute(statement);
  }
};
