
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registrationSchema, loginSchema } from '../../src/modules/auth/auth.validation.js';

const validUser = {
  name: 'Tushar Kumar',
  email: 'tushar@example.com',
  password: 'Password123',
  confirmPassword: 'Password123',
  contactNumber: '9876543210',
  termsAccepted: true,
};

test('should accept valid registration data', () => {
  const result = registrationSchema.safeParse(validUser);
  assert.equal(result.success, true);
});

test('should reject an empty name', () => {
  const result = registrationSchema.safeParse({
    ...validUser,
    name: '',
  });

  assert.equal(result.success, false);
});

test('should reject an invalid email', () => {
  const result = registrationSchema.safeParse({
    ...validUser,
    email: 'invalid-email',
  });

  assert.equal(result.success, false);
});

test('should reject a password shorter than 8 characters', () => {
  const result = registrationSchema.safeParse({
    ...validUser,
    password: 'Pass123',
  });

  assert.equal(result.success, false);
});

test('should accept a password of exactly 8 characters', () => {
  const result = registrationSchema.safeParse({
    ...validUser,
    password: 'Pass1234',
    confirmPassword: 'Pass1234',
  });

  assert.equal(result.success, true);
});

test('should reject a missing name', () => {
  const { name, ...user } = validUser;
  const result = registrationSchema.safeParse(user);

  assert.equal(result.success, false);
});

test('should reject a missing email', () => {
  const { email, ...user } = validUser;
  const result = registrationSchema.safeParse(user);

  assert.equal(result.success, false);
});

test('should reject a missing password', () => {
  const { password, ...user } = validUser;
  const result = registrationSchema.safeParse(user);

  assert.equal(result.success, false);
});

test('should accept valid login data', () => {
  const result = loginSchema.safeParse({
    email: 'tushar@example.com',
    password: 'Password123',
  });

  assert.equal(result.success, true);
});

test('should reject an invalid login email', () => {
  const result = loginSchema.safeParse({
    email: 'invalid-email',
    password: 'Password123',
  });

  assert.equal(result.success, false);
});

test('should reject an empty login password', () => {
  const result = loginSchema.safeParse({
    email: 'tushar@example.com',
    password: '',
  });

  assert.equal(result.success, false);
});

test('should normalize login email to lowercase', () => {
  const result = loginSchema.safeParse({
    email: 'TUSHAR@EXAMPLE.COM',
    password: 'Password123',
  });

  assert.equal(result.success, true);
  assert.equal(result.data.email, 'tushar@example.com');
});
