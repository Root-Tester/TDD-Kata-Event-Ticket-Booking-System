import { randomUUID } from 'node:crypto';
import db from '../../database/init.js';
import { isRemoteDatabase } from '../../database/connection.js';
import { getRow, runStatement, withRemoteTransaction } from '../../database/query.js';
import {
  generateRefreshToken,
  hashRefreshToken,
} from './refresh-token.utils.js';

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const createRefreshTokenError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  return error;
};

const assertValidRefreshToken = (refreshToken) => {
  if (typeof refreshToken !== 'string' || refreshToken.trim().length === 0) {
    throw createRefreshTokenError(
      'INVALID_REFRESH_TOKEN',
      'Refresh token is invalid'
    );
  }
};

const revokeTokenFamily = (database, familyId, revokedAt) => {
  runStatement(database, `
    UPDATE refresh_tokens
    SET revoked_at = COALESCE(revoked_at, ?)
    WHERE family_id = ?
  `, revokedAt, familyId);
};

export const createRefreshTokenSession = async (userId, database = db) => {
  const refreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const familyId = randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS).toISOString();

  await runStatement(database, `
    INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
    VALUES (?, ?, ?, ?)
  `, userId, familyId, tokenHash, expiresAt);

  return {
    refreshToken,
    expiresAt,
  };
};

export const rotateRefreshTokenSession = async (refreshToken, database = db) => {
  assertValidRefreshToken(refreshToken);

  const tokenHash = hashRefreshToken(refreshToken);

  if (isRemoteDatabase(database)) {
    const outcome = await withRemoteTransaction(database, async (transaction) => {
      const existingToken = await getRow(transaction, `
        SELECT id, user_id, family_id, expires_at, used_at, revoked_at
        FROM refresh_tokens WHERE token_hash = ?
      `, tokenHash);
      if (!existingToken) return {
        ok: false, code: 'REFRESH_TOKEN_NOT_FOUND', message: 'Refresh token is invalid',
      };
      if (existingToken.revoked_at !== null) return {
        ok: false, code: 'REFRESH_TOKEN_REVOKED', message: 'Refresh token has been revoked',
      };
      if (existingToken.used_at !== null) {
        await runStatement(transaction, `
          UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, ?)
          WHERE family_id = ?
        `, new Date().toISOString(), existingToken.family_id);
        return {
          ok: false, code: 'REFRESH_TOKEN_REUSED', message: 'Refresh token reuse detected',
        };
      }
      const expiresAtMs = Date.parse(existingToken.expires_at);
      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) return {
        ok: false, code: 'REFRESH_TOKEN_EXPIRED', message: 'Refresh token has expired',
      };

      const usedAt = new Date().toISOString();
      const marked = await runStatement(transaction, `
        UPDATE refresh_tokens SET used_at = ?
        WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL
      `, usedAt, existingToken.id);
      if (marked.changes !== 1) return {
        ok: false, code: 'REFRESH_TOKEN_UNAVAILABLE', message: 'Refresh token is no longer active',
      };

      const nextRefreshToken = generateRefreshToken();
      await runStatement(transaction, `
        INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
        VALUES (?, ?, ?, ?)
      `, existingToken.user_id, existingToken.family_id,
      hashRefreshToken(nextRefreshToken), existingToken.expires_at);
      return {
        ok: true, userId: existingToken.user_id,
        refreshToken: nextRefreshToken, expiresAt: existingToken.expires_at,
      };
    });

    if (!outcome.ok) throw createRefreshTokenError(outcome.code, outcome.message);
    return {
      userId: outcome.userId,
      refreshToken: outcome.refreshToken,
      expiresAt: outcome.expiresAt,
    };
  }

  const rotateTransaction = database.transaction(() => {
    const existingToken = database.prepare(`
      SELECT id, user_id, family_id, expires_at, used_at, revoked_at
      FROM refresh_tokens
      WHERE token_hash = ?
    `).get(tokenHash);

    if (!existingToken) {
      return {
        ok: false,
        code: 'REFRESH_TOKEN_NOT_FOUND',
        message: 'Refresh token is invalid',
      };
    }

    if (existingToken.revoked_at !== null) {
      return {
        ok: false,
        code: 'REFRESH_TOKEN_REVOKED',
        message: 'Refresh token has been revoked',
      };
    }

    if (existingToken.used_at !== null) {
      const revokedAt = new Date().toISOString();
      revokeTokenFamily(database, existingToken.family_id, revokedAt);

      return {
        ok: false,
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Refresh token reuse detected',
      };
    }

    const expiresAtMs = Date.parse(existingToken.expires_at);
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      return {
        ok: false,
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Refresh token has expired',
      };
    }

    const usedAt = new Date().toISOString();
    const markUsedResult = database.prepare(`
      UPDATE refresh_tokens
      SET used_at = ?
      WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL
    `).run(usedAt, existingToken.id);

    if (markUsedResult.changes !== 1) {
      return {
        ok: false,
        code: 'REFRESH_TOKEN_UNAVAILABLE',
        message: 'Refresh token is no longer active',
      };
    }

    const nextRefreshToken = generateRefreshToken();
    const nextTokenHash = hashRefreshToken(nextRefreshToken);

    database.prepare(`
      INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(
      existingToken.user_id,
      existingToken.family_id,
      nextTokenHash,
      existingToken.expires_at
    );

    return {
      ok: true,
      userId: existingToken.user_id,
      refreshToken: nextRefreshToken,
      expiresAt: existingToken.expires_at,
    };
  });

  // Return rejection outcomes from the transaction so replay family revocation commits cleanly.
  const outcome = rotateTransaction.immediate();

  if (!outcome.ok) {
    throw createRefreshTokenError(outcome.code, outcome.message);
  }

  return {
    userId: outcome.userId,
    refreshToken: outcome.refreshToken,
    expiresAt: outcome.expiresAt,
  };
};

export const revokeRefreshTokenSession = async (refreshToken, database = db) => {
  assertValidRefreshToken(refreshToken);

  const tokenHash = hashRefreshToken(refreshToken);

  if (isRemoteDatabase(database)) {
    return withRemoteTransaction(database, async (transaction) => {
      const existingToken = await getRow(transaction, `
        SELECT id, family_id, used_at, revoked_at
        FROM refresh_tokens WHERE token_hash = ?
      `, tokenHash);
      if (!existingToken) return { revoked: false };
      if (existingToken.revoked_at !== null) return { revoked: true };
      const revokedAt = new Date().toISOString();
      if (existingToken.used_at !== null) {
        await runStatement(transaction, `
          UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, ?)
          WHERE family_id = ?
        `, revokedAt, existingToken.family_id);
        return { revoked: true };
      }
      await runStatement(transaction, `
        UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, ?)
        WHERE id = ?
      `, revokedAt, existingToken.id);
      return { revoked: true };
    });
  }

  const revokeTransaction = database.transaction(() => {
    const existingToken = database.prepare(`
      SELECT id, family_id, used_at, revoked_at
      FROM refresh_tokens
      WHERE token_hash = ?
    `).get(tokenHash);

    if (!existingToken) {
      return { revoked: false };
    }

    if (existingToken.revoked_at !== null) {
      return { revoked: true };
    }

    const revokedAt = new Date().toISOString();

    if (existingToken.used_at !== null) {
      revokeTokenFamily(database, existingToken.family_id, revokedAt);
      return { revoked: true };
    }

    database.prepare(`
      UPDATE refresh_tokens
      SET revoked_at = COALESCE(revoked_at, ?)
      WHERE id = ?
    `).run(revokedAt, existingToken.id);

    return { revoked: true };
  });

  return revokeTransaction.immediate();
};
