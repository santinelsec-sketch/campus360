const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../dist/app/app.js');

describe('Health Check and Server Base Architecture', () => {
  let server;
  let baseUrl;

  before((_, done) => {
    const app = createApp();
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      baseUrl = `http://127.0.0.1:${address.port}`;
      done();
    });
  });

  after((_, done) => {
    server.close(done);
  });

  test('GET /api/v1/health returns 200 with required health metrics', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);

    const data = await res.json();
    assert.ok(data.status === 'ok' || data.status === 'degraded');
    assert.equal(data.version, '1.0.0');
    assert.ok(typeof data.uptimeSeconds === 'number');
    assert.ok(typeof data.timestamp === 'string');
    assert.ok(data.database);
    assert.ok(['connected', 'disconnected'].includes(data.database.status));

    // Vérifier les en-têtes de sécurité
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(res.headers.get('content-security-policy'));
  });

  test('GET /health redirects to /api/v1/health', async () => {
    const res = await fetch(`${baseUrl}/health`, { redirect: 'manual' });
    assert.equal(res.status, 307);
    assert.ok(res.headers.get('location').includes('/api/v1/health'));
  });

  test('GET /api/v1 returns welcome information', async () => {
    const res = await fetch(`${baseUrl}/api/v1`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.name, 'Campus360 Central REST API');
    assert.equal(data.status, 'running');
  });

  test('GET /api/v1/unknown-endpoint returns structured 404', async () => {
    const res = await fetch(`${baseUrl}/api/v1/unknown-endpoint`);
    assert.equal(res.status, 404);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.equal(data.error.code, 'NOT_FOUND');
    assert.ok(data.timestamp);
  });
});
