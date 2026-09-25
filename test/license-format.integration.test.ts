import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { LicenseManager } from '../src/main/license-manager';
import { createLicensePayload, signLicense } from '../server/src/security/license-signing';

test('une licence signée par le serveur est validée par le client', () => {
  const { publicKey, privateKey } = LicenseManager.generateKeyPair();
  const payload = createLicensePayload({
    establishmentId: 'establishment-integration-test',
    planId: 'annual',
    status: 'active',
    startsAt: new Date(Date.now() - 60_000).toISOString(),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  });
  const signed = signLicense(payload, privateKey);

  assert.equal(typeof signed.signature, 'string');
  assert.match(signed.signature, /^[A-Za-z0-9+/]+={0,2}$/);
  assert.equal(LicenseManager.verifySignedLicense(signed, publicKey), true);
});