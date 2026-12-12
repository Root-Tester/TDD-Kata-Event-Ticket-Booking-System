import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateRefreshToken,
  hashRefreshToken,
} from '../../src/modules/auth/refresh-token.utils.js';

const HEX_64_REGEX = /^[0-9a-f]{64}$/;

test('generateRefreshToken returns a 64-character lowercase hex string', () => {
  const token = generateRefreshToken();

  assert.equal(typeof token, 'string');
  assert.equal(token.length, 64);
  assert.match(token, HEX_64_REGEX);
});

test('generateRefreshToken produces distinct tokens across repeated calls', () => {
  const sampleSize = 100;
  const tokens = new Set();

  for (let index = 0; index < sampleSize; index += 1) {
    tokens.add(generateRefreshToken());
  }

  assert.equal(tokens.size, sampleSize);
});

test('hashRefreshToken returns a 64-character hexadecimal SHA-256 digest', () => {
  const digest = hashRefreshToken('abc');

  assert.equal(typeof digest, 'string');
  assert.equal(digest.length, 64);
  assert.match(digest, HEX_64_REGEX);
  assert.equal(
    digest,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
});

test('hashRefreshToken produces the same hash for the same input', () => {
  const token = 'consistent-refresh-token-input';

  const firstHash = hashRefreshToken(token);
  const secondHash = hashRefreshToken(token);

  assert.equal(firstHash, secondHash);
});

test('hashRefreshToken produces different hashes for different inputs', () => {
  const firstHash = hashRefreshToken('refresh-token-one');
  const secondHash = hashRefreshToken('refresh-token-two');

  assert.notEqual(firstHash, secondHash);
});

test('hashRefreshToken does not return or mutate the original token', () => {
  const token = 'raw-refresh-token-value';
  const originalValue = String(token);

  const digest = hashRefreshToken(token);

  assert.equal(token, originalValue);
  assert.notEqual(digest, token);
});
