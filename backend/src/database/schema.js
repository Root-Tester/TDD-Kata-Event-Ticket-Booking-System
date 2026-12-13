
export const createUsersTable = (db) => {
  const existing = db.prepare(`
    SELECT sql
    FROM sqlite_master
    WHERE type = 'table' AND name = 'users'
  `).get();

  if (existing) {
    const columns = db.prepare('PRAGMA table_info(users)').all();
    const names = new Set(columns.map((column) => column.name));
    const profileColumns = [
      'contact_number',
      'organisation_name',
      'organisation_description',
      'organisation_location',
      'organisation_website',
      'administrative_designation',
      'profile_image',
    ];
    const missingProfileColumns = profileColumns.filter(
      (name) => !names.has(name)
    );
    const missingFourRoles =
      !existing.sql?.includes('organiser') ||
      !existing.sql?.includes('platform_admin');

    if (missingProfileColumns.length > 0 || missingFourRoles) {
      migrateUsersTable(db);
    } else if (!names.has('admin_approved')) {
      db.exec("ALTER TABLE users ADD COLUMN admin_approved INTEGER NOT NULL DEFAULT 1 CHECK (admin_approved IN (0, 1))");
    }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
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
    );
  `);
};

export const migrateUsersTable = (db) => {
  const tableExists = db.prepare(`
    SELECT 1 FROM sqlite_master
    WHERE type = 'table' AND name = 'users'
  `).get();

  if (!tableExists) {
    createUsersTable(db);
    return;
  }

  const columns = db.prepare('PRAGMA table_info(users)').all();
  const names = new Set(columns.map((column) => column.name));
  const profileSelect = [
    'contact_number',
    'organisation_name',
    'organisation_description',
    'organisation_location',
    'organisation_website',
    'administrative_designation',
    'profile_image',
    'admin_approved',
  ].filter((name) => names.has(name));
  const legacyUsers = db.prepare(`
    SELECT
      id,
      name,
      email,
      password_hash,
      role,
      created_at
      ${profileSelect.length > 0 ? `, ${profileSelect.join(', ')}` : ''}
    FROM users
  `).all();

  const adminEmail = typeof process.env.ADMIN_EMAIL === 'string'
    ? process.env.ADMIN_EMAIL.trim().toLowerCase()
    : '';

  db.pragma('foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec('ALTER TABLE users RENAME TO users_legacy');

    if (db.prepare(`
      SELECT 1 FROM sqlite_master
      WHERE type = 'table' AND name = 'bookings'
    `).get()) {
      db.exec('ALTER TABLE bookings RENAME TO bookings_legacy');
    }
    if (db.prepare(`
      SELECT 1 FROM sqlite_master
      WHERE type = 'table' AND name = 'refresh_tokens'
    `).get()) {
      db.exec('ALTER TABLE refresh_tokens RENAME TO refresh_tokens_legacy');
    }

    db.exec(`
      CREATE TABLE users (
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
      );

      CREATE TABLE bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL
          REFERENCES users(id) ON DELETE RESTRICT,
        event_id INTEGER NOT NULL
          REFERENCES events(id) ON DELETE RESTRICT,
        quantity INTEGER NOT NULL
          CHECK (typeof(quantity) = 'integer' AND quantity >= 1),
        unit_price_snapshot INTEGER NOT NULL
          CHECK (typeof(unit_price_snapshot) = 'integer'
            AND unit_price_snapshot >= 0),
        total_price INTEGER NOT NULL
          CHECK (typeof(total_price) = 'integer' AND total_price >= 0),
        booked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        status TEXT NOT NULL DEFAULT 'confirmed'
          CHECK (status IN ('confirmed', 'cancelled'))
      );

      CREATE TABLE refresh_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL
          REFERENCES users(id) ON DELETE CASCADE,
        family_id TEXT NOT NULL
          CHECK (length(trim(family_id)) > 0),
        token_hash TEXT NOT NULL UNIQUE
          CHECK (length(trim(token_hash)) > 0),
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        used_at TEXT DEFAULT NULL,
        revoked_at TEXT DEFAULT NULL
      );
    `);

    const insertUser = db.prepare(`
      INSERT INTO users (
        id, name, email, password_hash, role,
        contact_number, organisation_name,
        organisation_description, organisation_location,
        organisation_website, administrative_designation,
        profile_image, admin_approved, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const user of legacyUsers) {
      let role = user.role || 'customer';
      if (
        role === 'admin' &&
        adminEmail &&
        user.email.trim().toLowerCase() === adminEmail
      ) {
        role = 'platform_admin';
      }

      insertUser.run(
        user.id,
        user.name,
        user.email,
        user.password_hash,
        role,
        names.has('contact_number') ? user.contact_number : null,
        names.has('organisation_name') ? user.organisation_name : null,
        names.has('organisation_description') ? user.organisation_description : null,
        names.has('organisation_location') ? user.organisation_location : null,
        names.has('organisation_website') ? user.organisation_website : null,
        names.has('administrative_designation') ? user.administrative_designation : null,
        names.has('profile_image') ? user.profile_image : null,
        names.has('admin_approved') ? user.admin_approved : 1,
        user.created_at
      );
    }

    const copyTable = (legacyName, targetName, selectColumns) => {
      const exists = db.prepare(`
        SELECT 1 FROM sqlite_master
        WHERE type = 'table' AND name = ?
      `).get(legacyName);
      if (!exists) return;
      const rows = db.prepare(`SELECT ${selectColumns} FROM ${legacyName}`).all();
      if (rows.length === 0) return;
      if (targetName === 'bookings') {
        const insert = db.prepare(`
          INSERT INTO bookings (
            id, user_id, event_id, quantity,
            unit_price_snapshot, total_price, booked_at, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const row of rows) {
          insert.run(
            row.id,
            row.user_id,
            row.event_id,
            row.quantity,
            row.unit_price_snapshot,
            row.total_price,
            row.booked_at,
            row.status
          );
        }
      } else {
        const insert = db.prepare(`
          INSERT INTO refresh_tokens (
            id, user_id, family_id, token_hash,
            expires_at, created_at, used_at, revoked_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const row of rows) {
          insert.run(
            row.id,
            row.user_id,
            row.family_id,
            row.token_hash,
            row.expires_at,
            row.created_at,
            row.used_at,
            row.revoked_at
          );
        }
      }
    };

    copyTable(
      'bookings_legacy',
      'bookings',
      'id, user_id, event_id, quantity, unit_price_snapshot, total_price, booked_at, status'
    );
    copyTable(
      'refresh_tokens_legacy',
      'refresh_tokens',
      'id, user_id, family_id, token_hash, expires_at, created_at, used_at, revoked_at'
    );

    db.exec(`
      DROP TABLE IF EXISTS bookings_legacy;
      DROP TABLE IF EXISTS refresh_tokens_legacy;
      DROP TABLE users_legacy;
    `);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.pragma('foreign_keys = ON');
  }
};

export const createEventsTable = (db) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      venue TEXT NOT NULL,
      category TEXT NOT NULL,
      date_time TEXT NOT NULL,
      organiser_id INTEGER
        REFERENCES users(id) ON DELETE RESTRICT,
      ticket_price INTEGER NOT NULL
        CHECK (typeof(ticket_price) = 'integer' AND ticket_price >= 0),
      available_seats INTEGER NOT NULL
        CHECK (typeof(available_seats) = 'integer' AND available_seats >= 0),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const columns = db.prepare('PRAGMA table_info(events)').all();
  const names = new Set(columns.map((column) => column.name));
  if (!names.has('organiser_id')) {
    db.exec(`
      ALTER TABLE events
      ADD COLUMN organiser_id INTEGER
        REFERENCES users(id) ON DELETE RESTRICT
    `);
  }
  if (!names.has('moderation_status')) {
    db.exec("ALTER TABLE events ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'published'");
  }
  if (!names.has('image_url')) {
    db.exec('ALTER TABLE events ADD COLUMN image_url TEXT');
  }
  if (!names.has('description')) {
    db.exec('ALTER TABLE events ADD COLUMN description TEXT');
  }
};

export const createModerationTables = (db) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS event_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','dismissed')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
};

export const createBookingsTable = (db) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,
      event_id INTEGER NOT NULL
        REFERENCES events(id) ON DELETE RESTRICT,
      quantity INTEGER NOT NULL
        CHECK (typeof(quantity) = 'integer' AND quantity >= 1),
      unit_price_snapshot INTEGER NOT NULL
        CHECK (
          typeof(unit_price_snapshot) = 'integer'
          AND unit_price_snapshot >= 0
        ),
      total_price INTEGER NOT NULL
        CHECK (typeof(total_price) = 'integer' AND total_price >= 0),
      booked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      status TEXT NOT NULL DEFAULT 'confirmed'
        CHECK (status IN ('confirmed', 'cancelled'))
    );
  `);
};

export const createRefreshTokensTable = (db) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
      family_id TEXT NOT NULL
        CHECK (length(trim(family_id)) > 0),
      token_hash TEXT NOT NULL UNIQUE
        CHECK (length(trim(token_hash)) > 0),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      used_at TEXT DEFAULT NULL,
      revoked_at TEXT DEFAULT NULL
    );
  `);
};
