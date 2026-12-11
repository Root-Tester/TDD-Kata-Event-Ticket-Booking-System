import bcrypt from 'bcryptjs';
import db from '../../database/init.js';
import {signAuthToken} from '../../config/jwt.js';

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

export const loginUser = async ({ email, password }) => {
  const user = db.prepare(`
    SELECT id, name, email, password_hash, role, created_at
    FROM users
    WHERE email = ?
  `).get(email);

  if (!user) {
    return null;
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!passwordMatches) {
    return null;
  }

  const token = signAuthToken(user);

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      created_at: user.created_at,
    },
  };
};