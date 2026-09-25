const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../dist/app/app.js');
const connection = require('../dist/database/connection.js');
const { signAccessToken } = require('../dist/auth/jwt.js');

describe('Official License and Subscription API', () => {
  let server;
  let baseUrl;
  let users;
  let establishments;
  let licenses;
  let subscriptions;

  before((_, done) => {
    connection.query = async (text, params) => {
      const sql = text.toLowerCase().replace(/\s+/g, ' ').trim();
      if (sql.includes('select id from establishments where owner_user_id')) {
        return { rows: establishments.filter((item) => item.owner_user_id === params[0]) };
      }
      if (sql.includes('insert into installations')) return { rows: [] };
      if (sql.includes('select l.license_key_id')) return { rows: licenses.slice(0, 1) };
      if (sql.includes('select s.plan_id')) return { rows: subscriptions.slice(0, 1) };
      return { rows: [] };
    };

    const app = createApp();
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  after((_, done) => server.close(done));

  beforeEach(() => {
    users = [{ id: 'user-license-1', email: 'owner@school.cm' }];
    establishments = [{ id: 'est-license-1', owner_user_id: 'user-license-1' }];
    licenses = [];
    subscriptions = [];
  });

  function authHeaders() {
    return {
      Authorization: `Bearer ${signAccessToken({ sub: users[0].id, email: users[0].email }, 900)}`,
      'X-Installation-Id': 'installation-test-1',
      'X-Client-Version': '1.0.0',
    };
  }

  test('GET /api/v1/license refuse une licence absente', async () => {
    const response = await fetch(`${baseUrl}/api/v1/license`, { headers: authHeaders() });
    assert.equal(response.status, 404);
  });

  for (const status of ['ACTIVE', 'EXPIRED', 'SUSPENDED']) {
    test(`GET /api/v1/license expose le statut ${status}`, async () => {
      licenses = [{
        license_id: `lic-${status}`,
        establishment_id: 'est-license-1',
        plan_id: 'monthly',
        status: status.toLowerCase(),
        payment_status: status === 'ACTIVE' ? 'confirmed' : 'pending',
        starts_at: new Date(Date.now() - 1000).toISOString(),
        expires_at: status === 'EXPIRED' ? new Date(Date.now() - 1000).toISOString() : new Date(Date.now() + 86400000).toISOString(),
        activated_at: new Date().toISOString(),
      }];
      const response = await fetch(`${baseUrl}/api/v1/license`, { headers: authHeaders() });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.data.status, status);
      assert.equal(body.data.paymentStatus, status === 'ACTIVE' ? 'CONFIRMED' : 'PENDING');
    });
  }

  test('GET /api/v1/subscription calcule un abonnement expiré et canUse false', async () => {
    subscriptions = [{
      plan_id: 'monthly', status: 'active',
      starts_at: new Date(Date.now() - 86400000).toISOString(),
      expires_at: new Date(Date.now() - 1000).toISOString(), payment_status: 'paid',
    }];
    const response = await fetch(`${baseUrl}/api/v1/subscription`, { headers: authHeaders() });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.data.status, 'EXPIRED');
    assert.equal(body.data.canUse, false);
  });

  test('POST /api/v1/subscription/renew ne confirme pas le paiement', async () => {
    const response = await fetch(`${baseUrl}/api/v1/subscription/renew`, {
      method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId: 'annual', installationId: 'installation-test-1', appVersion: '1.0.0' }),
    });
    assert.equal(response.status, 202);
    const body = await response.json();
    assert.equal(body.data.status, 'PENDING');
    assert.equal(body.data.durationDays, 365);
  });
});