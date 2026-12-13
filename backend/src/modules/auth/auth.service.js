import bcrypt from 'bcryptjs';
import db from '../../database/init.js';
import { getRow, runStatement, isUniqueConstraintError } from '../../database/query.js';
import { signAuthToken } from '../../config/jwt.js';
import {
  createRefreshTokenSession,
  revokeRefreshTokenSession,
  rotateRefreshTokenSession,
} from './refresh-token.service.js';

const BCRYPT_WORK_FACTOR = 12;

export const hashPassword = (password) =>
  bcrypt.hash(password, BCRYPT_WORK_FACTOR);
const REFRESH_FAILURE_CODES = new Set([
  'INVALID_REFRESH_TOKEN',
  'REFRESH_TOKEN_NOT_FOUND',
  'REFRESH_TOKEN_REVOKED',
  'REFRESH_TOKEN_REUSED',
  'REFRESH_TOKEN_EXPIRED',
  'REFRESH_TOKEN_UNAVAILABLE',
]);

export class DuplicateEmailError extends Error {
  constructor() {
    super('Email address is already registered');
    this.name = 'DuplicateEmailError';
  }
}

export class PendingAdminApprovalError extends Error {
  constructor() {
    super('Your operational Admin account is awaiting Platform Admin approval.');
    this.name = 'PendingAdminApprovalError';
  }
}

export class InvalidRefreshSessionError extends Error {
  constructor(message = 'Invalid or expired refresh session') {
    super(message);
    this.name = 'InvalidRefreshSessionError';
  }
}

export class InvalidCurrentPasswordError extends Error {
  constructor() {
    super('Current password is incorrect');
    this.name = 'InvalidCurrentPasswordError';
  }
}

const publicProfileColumns = `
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
`;

const getPublicProfile = (id) =>
  getRow(db, `
    SELECT ${publicProfileColumns}
    FROM users
    WHERE id = ?
  `, id);

export const registerUser = async (registration) => {
  const {
    name,
    email,
    password,
  } = registration;
  const role = registration.accountType ??
    registration.role ??
    'customer';
  const passwordHash = await hashPassword(password);
  const adminApproved = role === 'admin' ? 0 : 1;

  try {
    const result = await runStatement(db, `
      INSERT INTO users (
        name,
        email,
        password_hash,
        role,
        contact_number,
        organisation_name,
        organisation_description,
        organisation_location,
        organisation_website,
        administrative_designation,
        admin_approved
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      name,
      email,
      passwordHash,
      role,
      registration.contactNumber ?? registration.contact_number ?? null,
      registration.organisationName ?? registration.organisation_name ?? null,
      registration.organisationDescription ??
        registration.organisation_description ??
        null,
      registration.organisationLocation ??
        registration.organisation_location ??
        null,
      registration.organisationWebsite ??
        registration.organisation_website ??
        null,
      registration.administrativeDesignation ??
        registration.administrative_designation ??
        null,
      adminApproved
    );

    return await getPublicProfile(result.lastInsertRowid);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new DuplicateEmailError();
    }

    throw error;
  }
};

export const loginUser = async ({ email, password }) => {
  const user = await getRow(db, `
    SELECT id, name, email, password_hash, role, admin_approved, created_at
    FROM users
    WHERE email = ?
  `, email);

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

  if (user.role === 'admin' && user.admin_approved !== 1) {
    throw new PendingAdminApprovalError();
  }

  const token = signAuthToken(user);
  const refreshSession = await createRefreshTokenSession(user.id);

  return {
    token,
    refreshToken: refreshSession.refreshToken,
    expiresAt: refreshSession.expiresAt,
    user: await getPublicProfile(user.id),
  };
};

export const refreshAuthSession = async (refreshToken) => {
  let rotatedSession;
  try {
    rotatedSession = await rotateRefreshTokenSession(refreshToken);
  } catch (error) {
    if (REFRESH_FAILURE_CODES.has(error?.code)) {
      throw new InvalidRefreshSessionError(error.message);
    }

    throw error;
  }

  const user = await getRow(db, `
    SELECT id, name, email, role, admin_approved, created_at
    FROM users
    WHERE id = ?
  `, rotatedSession.userId);

  if (!user) {
    await revokeRefreshTokenSession(rotatedSession.refreshToken);
    throw new InvalidRefreshSessionError('User session is no longer valid');
  }

  if (user.role === 'admin' && user.admin_approved !== 1) {
    await revokeRefreshTokenSession(rotatedSession.refreshToken);
    throw new InvalidRefreshSessionError('Operational Admin approval is required');
  }

  const token = signAuthToken(user);

  return {
    token,
    refreshToken: rotatedSession.refreshToken,
    expiresAt: rotatedSession.expiresAt,
    user: await getPublicProfile(user.id),
  };
};

export const logoutAuthSession = async (refreshToken) => {
  if (typeof refreshToken !== 'string' || refreshToken.trim().length === 0) {
    return { revoked: false };
  }

  return revokeRefreshTokenSession(refreshToken);
};

export const updateUserProfile = async (userId, updates) => {
  const existing = await getRow(db, `
    SELECT *
    FROM users
    WHERE id = ?
  `, userId);

  if (!existing) {
    return null;
  }

  const allowedFields = {
    name: typeof updates.name === 'string' ? updates.name.trim() : existing.name,
    email: typeof updates.email === 'string'
      ? updates.email.trim().toLowerCase()
      : existing.email,
    contact_number: typeof updates.contactNumber === 'string'
      ? updates.contactNumber.trim()
      : typeof updates.contact_number === 'string'
        ? updates.contact_number.trim()
        : existing.contact_number,
    organisation_name: typeof updates.organisationName === 'string'
      ? updates.organisationName.trim()
      : typeof updates.organisation_name === 'string'
        ? updates.organisation_name.trim()
        : existing.organisation_name,
    organisation_description:
      typeof updates.organisationDescription === 'string'
        ? updates.organisationDescription.trim()
        : typeof updates.organisation_description === 'string'
          ? updates.organisation_description.trim()
          : existing.organisation_description,
    organisation_location:
      typeof updates.organisationLocation === 'string'
        ? updates.organisationLocation.trim()
        : typeof updates.organisation_location === 'string'
          ? updates.organisation_location.trim()
          : existing.organisation_location,
    organisation_website:
      typeof updates.organisationWebsite === 'string'
        ? updates.organisationWebsite.trim()
        : typeof updates.organisation_website === 'string'
          ? updates.organisation_website.trim()
          : existing.organisation_website,
    administrative_designation:
      typeof updates.administrativeDesignation === 'string'
        ? updates.administrativeDesignation.trim()
        : typeof updates.administrative_designation === 'string'
          ? updates.administrative_designation.trim()
          : existing.administrative_designation,
    profile_image:
      typeof updates.profileImage === 'string'
        ? updates.profileImage.trim()
        : typeof updates.profile_image === 'string'
          ? updates.profile_image.trim()
          : existing.profile_image,
  };

  if (!allowedFields.name || !allowedFields.email) {
    throw new Error('INVALID_PROFILE');
  }

  try {
    await runStatement(db, `
      UPDATE users
      SET
        name = ?,
        email = ?,
        contact_number = ?,
        organisation_name = ?,
        organisation_description = ?,
        organisation_location = ?,
        organisation_website = ?,
        administrative_designation = ?,
        profile_image = ?
      WHERE id = ?
    `,
      allowedFields.name,
      allowedFields.email,
      allowedFields.contact_number,
      allowedFields.organisation_name,
      allowedFields.organisation_description,
      allowedFields.organisation_location,
      allowedFields.organisation_website,
      allowedFields.administrative_designation,
      allowedFields.profile_image,
      userId
    );
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new DuplicateEmailError();
    }
    throw error;
  }

  return getPublicProfile(userId);
};

export const changeUserPassword = async (
  userId,
  currentPassword,
  newPassword
) => {
  if (
    typeof currentPassword !== 'string' ||
    typeof newPassword !== 'string' ||
    newPassword.length < 8
  ) {
    throw new Error('INVALID_PASSWORD_CHANGE');
  }

  const user = await getRow(db, `
    SELECT id, password_hash
    FROM users
    WHERE id = ?
  `, userId);

  if (!user) {
    return null;
  }

  const matches = await bcrypt.compare(currentPassword, user.password_hash);
  if (!matches) {
    throw new InvalidCurrentPasswordError();
  }

  const passwordHash = await hashPassword(newPassword);
  await runStatement(db, `
    UPDATE users
    SET password_hash = ?
    WHERE id = ?
  `, passwordHash, userId);

  await runStatement(db, `
    UPDATE refresh_tokens
    SET revoked_at = COALESCE(revoked_at, ?)
    WHERE user_id = ? AND revoked_at IS NULL
  `, new Date().toISOString(), userId);

  return true;
};
