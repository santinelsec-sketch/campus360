import crypto from 'node:crypto';

const JWT_SECRET = process.env.JWT_SECRET || 'campus360-jwt-secret-default-key-change-in-production';

export interface JwtPayload {
  sub: string;
  email: string;
  role?: string;
  iat: number;
  exp: number;
}

/**
 * Sign a short-lived access JWT token (default 15 minutes = 900 seconds)
 */
export function signAccessToken(payload: { sub: string; email: string; role?: string }, expiresInSeconds = 15 * 60): string {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds,
  };

  const base64Header = Buffer.from(JSON.stringify(header)).toString('base64url');
  const base64Payload = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const signatureInput = `${base64Header}.${base64Payload}`;
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(signatureInput).digest('base64url');

  return `${signatureInput}.${signature}`;
}

/**
 * Verify and decode an access JWT token
 */
export function verifyAccessToken(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, signature] = parts;
    const expectedSig = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');

    if (signature.length !== expectedSig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
      return null;
    }

    const payload: JwtPayload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Generate a secure cryptographically random refresh token and its SHA-256 hash
 */
export function generateRefreshToken(): { token: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  return { token: rawToken, tokenHash };
}

/**
 * Hash a raw refresh token using SHA-256 for database lookup
 */
export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
