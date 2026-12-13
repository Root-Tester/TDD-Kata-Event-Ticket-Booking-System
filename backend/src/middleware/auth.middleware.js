import { verifyAuthToken } from '../config/jwt.js';
import db from '../database/init.js';
import { getRow } from '../database/query.js';

const sendUnauthorized = (res) => {
  return res.status(401).json({
    success: false,
    message: 'Unauthorized',
  });
};

export const authenticate = async (req, res, next) => {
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

  const user = await getRow(db, `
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
      admin_approved,
      created_at
    FROM users
    WHERE id = ?
  `, payload.id);

  if (!user) {
    return sendUnauthorized(res);
  }

  if (user.role === 'admin' && user.admin_approved !== 1) {
    return res.status(403).json({ success: false, message: 'Operational Admin approval is required' });
  }

  const { admin_approved: _adminApproved, ...safeUser } = user;
  req.user = safeUser;
  return next();
};

export const optionallyAuthenticate = async (req, res, next) => {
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

    const user = await getRow(db, `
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
        admin_approved,
        created_at
      FROM users
      WHERE id = ?
    `, payload.id);

    if (user) {
      const { admin_approved: _adminApproved, ...safeUser } = user;
      req.user = safeUser;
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
  // Public operational admins are view-only. Event mutations remain available
  // to organisers (with ownership checks) and the seeded platform admin.
  if (!['platform_admin', 'organiser'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }
  return next();
};
