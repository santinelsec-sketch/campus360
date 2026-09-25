import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { LicenseManager } from '../src/main/license-manager';

test('refuse une licence valide uniquement parce que l horloge a recule', () => {
  const manager = Object.create(LicenseManager.prototype) as LicenseManager & {
    loadLicense: () => unknown;
  };
  const now = Date.now();
  const validTime = now;
  const license = {
    licenseId: 'clock-tamper-test',
    establishmentId: 'establishment-test',
    establishmentName: 'Test',
    ownerEmail: 'owner@example.test',
    ownerName: 'Owner',
    plan: 'starter',
    issuedAt: new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    status: 'ACTIVE' as const,
  };

  manager.loadLicense = () => license;
  (manager as unknown as { trustedTimeForTest: number }).trustedTimeForTest = now - 3 * 24 * 60 * 60 * 1000;
  (manager as unknown as { licensePath: string; trustedTimePath: string }).licensePath = `${process.cwd()}\\.license-clock-test.json`;
  (manager as unknown as { licensePath: string; trustedTimePath: string }).trustedTimePath = `${process.cwd()}\\.license-clock-time.enc`;

  const originalNow = Date.now;
  try {
    Date.now = () => validTime;
    assert.equal(manager.isLicenseValid(), true, 'la licence doit être valide avant son expiration');

    Date.now = () => now + 2 * 24 * 60 * 60 * 1000;
    assert.equal(manager.isLicenseValid(), false, 'une licence expirée doit être refusée');

    Date.now = () => now - 3 * 24 * 60 * 60 * 1000;
    assert.equal(
      manager.isLicenseValid(),
      false,
      'un retour d horloge ne doit pas rendre une licence expirée valide',
    );
  } finally {
    Date.now = originalNow;
  }
});
