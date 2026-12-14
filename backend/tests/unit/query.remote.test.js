import assert from 'node:assert/strict';
import test from 'node:test';
import { markRemoteDatabase } from '../../src/database/connection.js';
import { getRow, getRows, runStatement } from '../../src/database/query.js';

const createRemoteTransaction = (result) => {
  const calls = [];
  const transaction = markRemoteDatabase({
    execute: async (statement) => {
      calls.push(statement);
      return result;
    },
  });

  return { transaction, calls };
};

test('getRow binds arguments with the Turso transaction input format', async () => {
  const expectedRow = { id: 1, moderation_status: 'published' };
  const { transaction, calls } = createRemoteTransaction({
    rows: [expectedRow],
  });

  const row = await getRow(
    transaction,
    'SELECT id, moderation_status FROM events WHERE id = ?',
    1
  );

  assert.deepEqual(row, expectedRow);
  assert.deepEqual(calls, [{
    sql: 'SELECT id, moderation_status FROM events WHERE id = ?',
    args: [1],
  }]);
});

test('getRows binds arguments with the Turso transaction input format', async () => {
  const expectedRows = [{ id: 1 }, { id: 2 }];
  const { transaction, calls } = createRemoteTransaction({ rows: expectedRows });

  const rows = await getRows(
    transaction,
    'SELECT id FROM events WHERE organiser_id = ?',
    7
  );

  assert.deepEqual(rows, expectedRows);
  assert.deepEqual(calls, [{
    sql: 'SELECT id FROM events WHERE organiser_id = ?',
    args: [7],
  }]);
});

test('runStatement binds arguments and returns Turso mutation metadata', async () => {
  const { transaction, calls } = createRemoteTransaction({
    rowsAffected: 1,
    lastInsertRowid: 42n,
  });

  const result = await runStatement(
    transaction,
    'UPDATE events SET available_seats = available_seats - ? WHERE id = ?',
    1,
    9
  );

  assert.deepEqual(result, { changes: 1, lastInsertRowid: 42 });
  assert.deepEqual(calls, [{
    sql: 'UPDATE events SET available_seats = available_seats - ? WHERE id = ?',
    args: [1, 9],
  }]);
});
