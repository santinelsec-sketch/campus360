import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const TOKEN_BYTES = 32;
const TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface ActivationTokenRecord {
  tokenHash: string;
  expiresAt: Date;
}

export function createActivationToken(now = new Date()): {
  token: string;
  record: ActivationTokenRecord;
} {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  return {
    token,
    record: {
      tokenHash: hashActivationToken(token),
      expiresAt: new Date(now.getTime() + TOKEN_TTL_MS),
    },
  };
}

export function hashActivationToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function isActivationTokenUsable(
  record: { tokenHash: string; expiresAt: Date; usedAt?: Date | null },
  token: string,
  now = new Date()
): boolean {
  if (record.usedAt) {
    return false;
  }

  if (record.expiresAt.getTime() <= now.getTime()) {
    return false;
  }

  const computedHash = hashActivationToken(token);
  if (computedHash.length !== record.tokenHash.length) {
    return false;
  }

  // Comparaison en temps constant pour éviter les attaques temporelles
  try {
    const bufA = Buffer.from(computedHash, 'utf8');
    const bufB = Buffer.from(record.tokenHash, 'utf8');
    return timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}
