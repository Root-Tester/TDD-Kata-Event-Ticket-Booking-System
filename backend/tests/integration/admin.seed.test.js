import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';

import app from '../../src/app.js';
import db from '../../src/database/init.js';
import {
  AdminSeedConflictError,
  seedAdmin,
  seedDemoEvent,
} from '../../src/database/seed.js';
import {
  validateAvailableSeats,
  validateEventCategory,
  validateEventCode,
  validateEventDateTime,
  validateEventName,
  validateEventVenue,
  validateTicketPrice,
} from '../../src/modules/events/event.validation.js';

const ADMIN_CONFIG = {
  name: 'Platform Admin',
  email: 'admin@eventsphere.test',
  password: 'SeedAdminTestPassword!1',
};

describe('Administrator seeding and role boundaries', () => {
  beforeEach(() => {
    db.prepare('DELETE FROM refresh_tokens').run();
    db.prepare('DELETE FROM bookings').run();
    db.prepare('DELETE FROM events').run();
    db.prepare('DELETE FROM users').run();
  });

  test('creates the platform administrator when missing with hashed password and platform_admin role', async () => {
    const result = await seedAdmin(db, ADMIN_CONFIG);

    assert.equal(result.status, 'created');
    assert.equal(result.user.email, ADMIN_CONFIG.email);
    assert.equal(result.user.role, 'platform_admin');
    assert.equal(result.user.password, undefined);
    assert.equal(result.user.password_hash, undefined);

    const stored = db
      .prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ?')
      .get(ADMIN_CONFIG.email);

    assert.ok(stored);
    assert.equal(stored.role, 'platform_admin');
    assert.notEqual(stored.password_hash, ADMIN_CONFIG.password);
    assert.equal(await bcrypt.compare(ADMIN_CONFIG.password, stored.password_hash), true);
  });

  test('is idempotent on repeated seeding and does not overwrite existing admin password', async () => {
    const first = await seedAdmin(db, ADMIN_CONFIG);
    assert.equal(first.status, 'created');

    const second = await seedAdmin(db, {
      ...ADMIN_CONFIG,
      password: 'DifferentPassword!999',
    });

    assert.equal(second.status, 'already_exists');

    const admins = db
      .prepare('SELECT id, password_hash, role FROM users WHERE email = ?')
      .all(ADMIN_CONFIG.email);

    assert.equal(admins.length, 1);
    assert.equal(admins[0].role, 'platform_admin');
    assert.equal(
      await bcrypt.compare(ADMIN_CONFIG.password, admins[0].password_hash),
      true
    );
    assert.equal(
      await bcrypt.compare('DifferentPassword!999', admins[0].password_hash),
      false
    );
  });

  test('rejects seeding without silently promoting an existing customer with the same email', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Existing Customer',
        email: ADMIN_CONFIG.email,
        password: 'CustomerPassword!1',
        confirmPassword: 'CustomerPassword!1',
        contactNumber: '9876543210',
        termsAccepted: true,
      });

    await assert.rejects(
      () => seedAdmin(db, ADMIN_CONFIG),
      AdminSeedConflictError
    );

    const user = db
      .prepare('SELECT role FROM users WHERE email = ?')
      .get(ADMIN_CONFIG.email);
    assert.equal(user.role, 'customer');
  });

  test('rejects partial or invalid administrator seed configuration', async () => {
    await assert.rejects(
      () => seedAdmin(db, { email: ADMIN_CONFIG.email, password: '' }),
      /ADMIN_EMAIL and ADMIN_PASSWORD/
    );
    await assert.rejects(
      () => seedAdmin(db, { email: '', password: ADMIN_CONFIG.password }),
      /ADMIN_EMAIL and ADMIN_PASSWORD/
    );
    await assert.rejects(
      () => seedAdmin(db, { email: 'not-an-email', password: ADMIN_CONFIG.password }),
      /Invalid administrator/
    );
    await assert.rejects(
      () => seedAdmin(db, { email: ADMIN_CONFIG.email, password: 'short' }),
      /Invalid administrator/
    );
  });

  test('public registration supports the public admin role and never accepts platform_admin', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Attempted Admin',
        email: 'wannabe@example.com',
        password: 'CustomerPassword!1',
        confirmPassword: 'CustomerPassword!1',
        contactNumber: '9876543210',
        termsAccepted: true,
        accountType: 'admin',
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.user.role, 'admin');

    const stored = db
      .prepare('SELECT id, role, admin_approved FROM users WHERE email = ?')
      .get('wannabe@example.com');
    assert.equal(stored.role, 'admin');
    assert.equal(stored.admin_approved, 0);

    const pendingLogin = await request(app).post('/api/auth/login').send({
      email: 'wannabe@example.com', password: 'CustomerPassword!1',
    });
    assert.equal(pendingLogin.status, 403);
    assert.match(pendingLogin.body.message, /approval/i);

    await seedAdmin(db, ADMIN_CONFIG);
    const platformLogin = await request(app).post('/api/auth/login').send({
      email: ADMIN_CONFIG.email, password: ADMIN_CONFIG.password,
    });
    assert.equal(platformLogin.status, 200);
    const approvals = await request(app)
      .get('/api/platform/admin-approvals')
      .set('Authorization', `Bearer ${platformLogin.body.token}`);
    assert.equal(approvals.status, 200);
    assert.equal(approvals.body.users.length, 1);
    assert.equal(approvals.body.users[0].email, 'wannabe@example.com');

    const approval = await request(app)
      .put(`/api/platform/admin-approvals/${stored.id}/approve`)
      .set('Authorization', `Bearer ${platformLogin.body.token}`);
    assert.equal(approval.status, 200);
    assert.equal(approval.body.user.admin_approved, 1);

    const approvedLogin = await request(app).post('/api/auth/login').send({
      email: 'wannabe@example.com', password: 'CustomerPassword!1',
    });
    assert.equal(approvedLogin.status, 200);
    assert.equal(approvedLogin.body.user.role, 'admin');

    const platformAttempt = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Attempted Platform Admin',
        email: 'wannabe-platform@example.com',
        password: 'CustomerPassword!1',
        confirmPassword: 'CustomerPassword!1',
        contactNumber: '9876543210',
        termsAccepted: true,
        accountType: 'platform_admin',
      });
    assert.equal(platformAttempt.status, 400);
  });

  test('seeded administrator can log in and access admin-only endpoints while customers are denied', async () => {
    await seedAdmin(db, ADMIN_CONFIG);

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: ADMIN_CONFIG.email,
        password: ADMIN_CONFIG.password,
      });

    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.user.role, 'platform_admin');
    const adminToken = adminLogin.body.token;

    const eventPayload = {
      name: 'Admin Verified Event',
      venue: 'Main Auditorium',
      category: 'Technology',
      date_time: new Date(Date.now() + 14 * 86400000).toISOString(),
      ticket_price: 25000,
      available_seats: 50,
    };

    const adminCreate = await request(app)
      .post('/api/events/')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(eventPayload);

    assert.equal(adminCreate.status, 201);
    assert.equal(validateEventCode(adminCreate.body.event.event_code), true);

    await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Regular Customer',
        email: 'customer@example.com',
        password: 'CustomerPassword!1',
        confirmPassword: 'CustomerPassword!1',
        contactNumber: '9876543210',
        termsAccepted: true,
      });

    const customerLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'customer@example.com',
        password: 'CustomerPassword!1',
      });

    assert.equal(customerLogin.status, 200);
    const customerToken = customerLogin.body.token;

    const customerCreate = await request(app)
      .post('/api/events/')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(eventPayload);

    assert.equal(customerCreate.status, 403);
  });

  test('demo event seeder creates one valid upcoming sample event idempotently in non-production and skips production', async () => {
    const prodResult = await seedDemoEvent(db, { nodeEnv: 'production' });
    assert.equal(prodResult.status, 'skipped_production');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM events').get().count, 0);

    const first = await seedDemoEvent(db, { nodeEnv: 'development' });
    assert.equal(first.status, 'created');
    assert.equal(validateEventCode(first.event.event_code), true);
    assert.equal(validateEventName(first.event.name), true);
    assert.equal(validateEventVenue(first.event.venue), true);
    assert.equal(validateEventCategory(first.event.category), true);
    assert.equal(validateEventDateTime(first.event.date_time), true);
    assert.equal(validateTicketPrice(first.event.ticket_price), true);
    assert.equal(validateAvailableSeats(first.event.available_seats), true);

    const second = await seedDemoEvent(db, { nodeEnv: 'development' });
    assert.equal(second.status, 'already_exists');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM events').get().count, 1);
  });
});
