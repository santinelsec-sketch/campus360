import { createSign, createVerify, randomUUID } from 'node:crypto';

export interface LicensePayload {
  licenseId: string;
  establishmentId: string;
  planId: string;
  status: 'active' | 'expired' | 'suspended' | 'cancelled';
  startsAt: string;
  expiresAt: string;
  issuedAt: string;
}

export interface SignedLicense {
  payload: LicensePayload;
  signature: string;
}

export function createLicensePayload(
  input: Omit<LicensePayload, 'licenseId' | 'issuedAt'>
): LicensePayload {
  return {
    ...input,
    licenseId: randomUUID(),
    issuedAt: new Date().toISOString(),
  };
}

export function signLicense(payload: LicensePayload, privateKeyPem: string): SignedLicense {
  const data = JSON.stringify(payload);
  const signer = createSign('RSA-SHA256');
  signer.update(data);
  signer.end();
  return {
    payload,
    signature: signer.sign(privateKeyPem, 'base64'),
  };
}

export function verifyLicense(license: SignedLicense, publicKeyPem: string): boolean {
  try {
    const verifier = createVerify('RSA-SHA256');
    verifier.update(JSON.stringify(license.payload));
    verifier.end();
    return verifier.verify(publicKeyPem, license.signature, 'base64');
  } catch {
    return false;
  }
}
