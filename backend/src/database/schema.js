
export const createUsersTable = (db) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer'
        CHECK (role IN ('customer', 'admin')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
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
      ticket_price INTEGER NOT NULL
        CHECK (typeof(ticket_price) = 'integer' AND ticket_price >= 0),
      available_seats INTEGER NOT NULL
        CHECK (typeof(available_seats) = 'integer' AND available_seats >= 0),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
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