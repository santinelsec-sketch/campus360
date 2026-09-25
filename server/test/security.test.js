const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { generateKeyPairSync } = require('node:crypto');
const { createApp } = require('../dist/app/app.js');
const { createLicensePayload, signLicense, verifyLicense } = require('../dist/security/license-signing.js');

describe('CORS and Security Headers', () => {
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

  test('OPTIONS preflight allows allowed origin', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'GET',
      },
    });

    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  });

  test('Rejects disallowed CORS origin', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      headers: {
        Origin: 'http://malicious-site.com',
      },
    });

    assert.equal(res.status, 403);
    const data = await res.json();
    assert.equal(data.error.code, 'CORS_FORBIDDEN');
  });

  test('Response includes RateLimit headers', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.ok(res.headers.get('x-ratelimit-limit'));
    assert.ok(res.headers.get('x-ratelimit-remaining'));
  });
});

describe('RSA License Structure Compatibility', () => {
  test('signLicense and verifyLicense works with RSA-2048 keypair', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    const payload = createLicensePayload({
      establishmentId: '11111111-1111-1111-1111-111111111111',
      planId: 'annual',
      status: 'active',
      startsAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    });

    const signedLicense = signLicense(payload, privateKey);
    assert.ok(signedLicense.signature);
    assert.equal(signedLicense.payload.licenseId, payload.licenseId);

    const isValid = verifyLicense(signedLicense, publicKey);
    assert.equal(isValid, true);

    const tampered = {
      ...signedLicense,
      payload: { ...signedLicense.payload, status: 'cancelled' },
    };
    assert.equal(verifyLicense(tampered, publicKey), false);
  });
});
