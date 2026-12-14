import { isRemoteDatabase, markRemoteDatabase } from './connection.js';

export const getRow = (database, sql, ...args) => {
  if (!isRemoteDatabase(database)) {
    return database.prepare(sql).get(...args);
  }

  return database.execute({ sql, args }).then((result) => result.rows[0]);
};

export const getRows = (database, sql, ...args) => {
  if (!isRemoteDatabase(database)) {
    return database.prepare(sql).all(...args);
  }

  return database.execute({ sql, args }).then((result) => result.rows);
};

export const runStatement = (database, sql, ...args) => {
  if (!isRemoteDatabase(database)) {
    return database.prepare(sql).run(...args);
  }

  return database.execute({ sql, args }).then((result) => ({
    changes: Number(result.rowsAffected ?? 0),
    lastInsertRowid: result.lastInsertRowid === undefined
      ? undefined
      : Number(result.lastInsertRowid),
  }));
};

export const executeSql = (database, sql) => {
  if (!isRemoteDatabase(database)) {
    return database.exec(sql);
  }
  return database.execute(sql);
};

export const mapResult = (result, mapper) =>
  result && typeof result.then === 'function'
    ? result.then(mapper)
    : mapper(result);

export const withRemoteTransaction = async (database, callback) => {
  const transaction = markRemoteDatabase(await database.transaction('write'));
  try {
    const result = await callback(transaction);
    await transaction.commit();
    return result;
  } catch (error) {
    try {
      await transaction.rollback();
    } catch {
      // Preserve the query/transaction error if the remote service already rolled back.
    }
    throw error;
  }
};

export const isUniqueConstraintError = (error) =>
  error?.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
  error?.code === 'SQLITE_CONSTRAINT' && /unique/i.test(error.message ?? '');
