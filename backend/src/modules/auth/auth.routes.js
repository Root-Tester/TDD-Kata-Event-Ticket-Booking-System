import { Router } from 'express';
import {
  authenticate,
  requirePlatformAdmin,
} from '../../middleware/auth.middleware.js';
import db from '../../database/init.js';
import { getRow, getRows, runStatement } from '../../database/query.js';
import {
  registrationSchema,
  loginSchema,
  profileUpdateSchema,
  passwordChangeSchema,
} from './auth.validation.js';
import {
  DuplicateEmailError,
  PendingAdminApprovalError,
  InvalidRefreshSessionError,
  registerUser,
  loginUser,
  refreshAuthSession,
  logoutAuthSession,
  updateUserProfile,
  changeUserPassword,
  InvalidCurrentPasswordError,
} from './auth.service.js';

const REFRESH_TOKEN_COOKIE_NAME = 'refresh_token';
const loginAttempts = new Map();
const LOGIN_RATE_LIMIT = 10;
const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;

const loginRateLimiter = (req, res, next) => {
  const email =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : 'unknown';
  const key = `${req.ip || req.socket?.remoteAddress || 'unknown'}:${email}`;
  const now = Date.now();
  const record = loginAttempts.get(key);

  if (!record || record.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_RATE_WINDOW_MS });
    return next();
  }

  if (record.count >= LOGIN_RATE_LIMIT) {
    return res.status(429).json({
      success: false,
      message: 'Too many login attempts. Please try again later.',
    });
  }

  record.count += 1;
  loginAttempts.set(key, record);
  return next();
};

const getRefreshCookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  path: '/api/auth',
  secure: process.env.NODE_ENV === 'production',
});

const setRefreshCookie = (res, refreshToken, expiresAt) => {
  const options = getRefreshCookieOptions();
  if (expiresAt) {
    options.expires = new Date(expiresAt);
  }
  res.cookie(REFRESH_TOKEN_COOKIE_NAME, refreshToken, options);
};

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, getRefreshCookieOptions());
};

const readCookie = (req, cookieName) => {
  const cookieHeader = req.get('Cookie');
  if (typeof cookieHeader !== 'string' || cookieHeader.length === 0) {
    return null;
  }

  for (const segment of cookieHeader.split(';')) {
    const separatorIndex = segment.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }

    const name = segment.slice(0, separatorIndex).trim();
    if (name !== cookieName) {
      continue;
    }

    const rawValue = segment.slice(separatorIndex + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return null;
    }
  }

  return null;
};

const isSameOriginRequest = (req) => {
  const secFetchSite = req.get('Sec-Fetch-Site');
  if (typeof secFetchSite === 'string' && secFetchSite.toLowerCase() === 'cross-site') {
    return false;
  }

  const origin = req.get('Origin');
  if (typeof origin !== 'string') {
    return true;
  }

  const configuredFrontendUrl = process.env.FRONTEND_URL;
  if (typeof configuredFrontendUrl === 'string') {
    const allowedOrigins = configuredFrontendUrl
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (allowedOrigins.includes(origin)) {
      return true;
    }
  }

  const requestHost = req.get('Host');
  if (!requestHost) {
    return false;
  }

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  if (!['http:', 'https:'].includes(parsedOrigin.protocol)) {
    return false;
  }

  return parsedOrigin.host === requestHost;
};

const requireSameOrigin = (req, res, next) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }

  return next();
};

const router = Router();

router.post('/register', async (req, res) => {
  const result = registrationSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      errors: result.error.flatten(),
    });
  }

  try {
    const user = await registerUser(result.data);

    return res.status(201).json({
      success: true,
      user,
    });
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      return res.status(409).json({
        success: false,
        message: 'Email address is already registered',
      });
    }

    console.error('User registration failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.post('/login', loginRateLimiter, async (req, res) => {
  const result = loginSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      errors: result.error.flatten(),
    });
  }

  try {
    const loginResult = await loginUser(result.data);
    if (!loginResult) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const email =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : 'unknown';
    loginAttempts.delete(
      `${req.ip || req.socket?.remoteAddress || 'unknown'}:${email}`
    );

    setRefreshCookie(res, loginResult.refreshToken, loginResult.expiresAt);

    return res.status(200).json({
      success: true,
      token: loginResult.token,
      user: loginResult.user,
    });
  } catch (error) {
    if (error instanceof PendingAdminApprovalError) {
      return res.status(403).json({ success: false, message: error.message });
    }
    console.error('User login failed:', error);

    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.post('/refresh', requireSameOrigin, async (req, res) => {
  const refreshToken = readCookie(req, REFRESH_TOKEN_COOKIE_NAME);

  if (!refreshToken) {
    return res.status(401).json({
      success: false,
      message: 'Refresh token is required',
    });
  }

  try {
    const refreshResult = await refreshAuthSession(refreshToken);

    setRefreshCookie(res, refreshResult.refreshToken, refreshResult.expiresAt);

    return res.status(200).json({
      success: true,
      token: refreshResult.token,
      user: refreshResult.user,
    });
  } catch (error) {
    if (error instanceof InvalidRefreshSessionError) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh session',
      });
    }

    console.error('Session refresh failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.post('/logout', requireSameOrigin, async (req, res) => {
  const refreshToken = readCookie(req, REFRESH_TOKEN_COOKIE_NAME);

  try {
    await logoutAuthSession(refreshToken);
    clearRefreshCookie(res);

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    console.error('User logout failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.get('/me', authenticate, (req, res) => {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
});

router.put('/me', authenticate, async (req, res) => {
  const result = profileUpdateSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      success: false,
      errors: result.error.flatten(),
    });
  }

  try {
    const user = await updateUserProfile(req.user.id, result.data);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    return res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      return res.status(409).json({
        success: false,
        message: 'Email address is already registered',
      });
    }
    if (error.message === 'INVALID_PROFILE') {
      return res.status(400).json({
        success: false,
        message: 'Invalid profile details',
      });
    }

    console.error('Profile update failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.put('/password', authenticate, async (req, res) => {
  const result = passwordChangeSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      success: false,
      errors: result.error.flatten(),
    });
  }

  const confirmation =
    result.data.confirmPassword ??
    result.data.confirm_password;
  if (confirmation && confirmation !== result.data.newPassword) {
    return res.status(400).json({
      success: false,
      message: 'Passwords do not match',
    });
  }

  try {
    await changeUserPassword(
      req.user.id,
      result.data.currentPassword,
      result.data.newPassword
    );
    return res.status(200).json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    if (error instanceof InvalidCurrentPasswordError) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }
    if (error.message === 'INVALID_PASSWORD_CHANGE') {
      return res.status(400).json({
        success: false,
        message: 'Invalid password change details',
      });
    }

    console.error('Password change failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
    });
  }
});

router.get(
  '/platform/users',
  authenticate,
  requirePlatformAdmin,
  async (req, res) => {
    try {
      const users = await getRows(db, `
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
        ORDER BY created_at DESC
      `);

      return res.status(200).json({
        success: true,
        users,
      });
    } catch (error) {
      console.error('Platform user listing failed:', error);
      return res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    }
  }
);

router.put(
  '/platform/users/:id/role',
  authenticate,
  requirePlatformAdmin,
  async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID',
      });
    }

    const userId = Number(req.params.id);
    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID',
      });
    }

    if (
      !req.body ||
      typeof req.body !== 'object' ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length !== 1 ||
      !Object.prototype.hasOwnProperty.call(req.body, 'role')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid input',
      });
    }

    const role = req.body.role;
    if (!['customer', 'organiser', 'admin', 'platform_admin'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid role',
      });
    }

    if (userId === req.user.id && role !== 'platform_admin') {
      return res.status(400).json({
        success: false,
        message: 'Platform Admin cannot remove their own platform role',
      });
    }

    const result = await runStatement(db, `
      UPDATE users
      SET role = ?
      WHERE id = ?
    `, role, userId);

    if (result.changes !== 1) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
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
        created_at
      FROM users
      WHERE id = ?
    `, userId);

    return res.status(200).json({
      success: true,
      user,
    });
  }
);

export default router;
