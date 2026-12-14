import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';

process.env.VERCEL = '1';
process.env.VERCEL_PROJECT_PRODUCTION_URL = 'eventsphere-production.example';

const { default: app } = await import('../../../app.js');

test('redirects deployment-specific page URLs to the production host and preserves the path', async () => {
  const response = await request(app)
    .get('/events/42?source=shared-link')
    .set('Host', 'eventsphere-preview-abc.vercel.app')
    .expect(308);

  assert.equal(
    response.headers.location,
    'https://eventsphere-production.example/events/42?source=shared-link'
  );
});
