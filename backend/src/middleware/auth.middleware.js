import { verifyAuthToken } from '../config/jwt.js';
import db from '../database/init.js';

const sendUnauthorized = (res) => {
  return res.status(401).json({
    success: false,
    message: 'Unauthorized',
  });
};

export const authenticate = (req, res, next) => {
  const authorization = req.get('Authorization');
  const match = typeof authorization === 'string'
    ? /^Bearer ([^\s]+)$/.exec(authorization)
    : null;

  if (!match) {
    return sendUnauthorized(res);
  }

  let payload;
  try {
    payload = verifyAuthToken(match[1]);
  } catch {
    return sendUnauthorized(res);
  }

  if (
    typeof payload !== 'object' ||
    payload === null ||
    !Number.isSafeInteger(payload.id) ||
    payload.id <= 0
  ) {
    return sendUnauthorized(res);
  }

  const user = db.prepare(`
    SELECT id, name, email, role, created_at
    FROM users
    WHERE id = ?
  `).get(payload.id);

  if (!user) {
    return sendUnauthorized(res);
  }

  req.user = user;
  return next();
};

export const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return sendUnauthorized(res);
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }

  return next();
};
