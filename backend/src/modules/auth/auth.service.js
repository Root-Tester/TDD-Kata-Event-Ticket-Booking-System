import bcrypt from 'bcryptjs';
import db from '../../database/init.js';

const BCRYPT_WORK_FACTOR = 12;

export class DuplicateEmailError extends Error {
  constructor() {
    super('Email address is already registered');
    this.name = 'DuplicateEmailError';
  }
}

export const registerUser = async ({ name, email, password }) => {
  const passwordHash = await bcrypt.hash(password, BCRYPT_WORK_FACTOR);

  try {
    const result = db.prepare(`
      INSERT INTO users (name, email, password_hash)
      VALUES (?, ?, ?)
    `).run(name, email, passwordHash);

    return db.prepare(`
      SELECT id, name, email, role, created_at
      FROM users
      WHERE id = ?
    `).get(result.lastInsertRowid);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new DuplicateEmailError();
    }

    throw error;
  }
};
