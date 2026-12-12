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
    SELECT
      id,
      name,
      email,
      role,
      contact_number,
      organisation_name,
      organisation_description,
      organisation_location,
      organisation_website,
      administrative_designation,
      profile_image,
      created_at
    FROM users
    WHERE id = ?
  `).get(payload.id);

  if (!user) {
    return sendUnauthorized(res);
  }

  req.user = user;
  return next();
};

export const optionallyAuthenticate = (req, res, next) => {
  const authorization = req.get('Authorization');
  const match = typeof authorization === 'string'
    ? /^Bearer ([^\s]+)$/.exec(authorization)
    : null;

  if (!match) {
    return next();
  }

  try {
    const payload = verifyAuthToken(match[1]);
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !Number.isSafeInteger(payload.id) ||
      payload.id <= 0
    ) {
      return next();
    }

    const user = db.prepare(`
      SELECT
        id,
        name,
        email,
        role,
        contact_number,
        organisation_name,
        organisation_description,
        organisation_location,
        organisation_website,
        administrative_designation,
        profile_image,
        created_at
      FROM users
      WHERE id = ?
    `).get(payload.id);

    if (user) {
      req.user = user;
    }
  } catch {
    // Public listings remain public when an optional token is invalid.
  }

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

export const requireCustomer = (req, res, next) => {
  if (!req.user) {
    return sendUnauthorized(res);
  }
  if (req.user.role !== 'customer') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }
  return next();
};

export const requireOrganiser = (req, res, next) => {
  if (!req.user) {
    return sendUnauthorized(res);
  }
  if (req.user.role !== 'organiser') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }
  return next();
};

export const requirePlatformAdmin = (req, res, next) => {
  if (!req.user) {
    return sendUnauthorized(res);
  }
  if (req.user.role !== 'platform_admin') {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }
  return next();
};

export const requireEventManager = (req, res, next) => {
  if (!req.user) {
    return sendUnauthorized(res);
  }
  if (!['admin', 'platform_admin', 'organiser'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }
  return next();
};
