import argon2 from 'argon2';
import crypto from 'crypto';

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Generates a cryptographically secure 6-digit verification code.
 */
export function generateVerificationCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Hashes a 6-digit verification code using SHA-256 for secure database storage.
 */
export function hashVerificationCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim()).digest('hex');
}

/**
 * Safely verifies a candidate code against the stored hash (or legacy plaintext).
 */
export function verifyVerificationCode(inputCode: string, storedHashOrPlain: string): boolean {
  if (!inputCode || !storedHashOrPlain) return false;
  const trimmed = inputCode.trim();

  // If stored as 64-char SHA-256 hash
  if (storedHashOrPlain.length === 64) {
    const inputHash = hashVerificationCode(trimmed);
    try {
      return crypto.timingSafeEqual(
        Buffer.from(inputHash, 'hex'),
        Buffer.from(storedHashOrPlain, 'hex'),
      );
    } catch {
      return false;
    }
  }

  // Legacy fallback if previously stored in plain text
  return trimmed === storedHashOrPlain;
}

export function sanitizeString(input: string): string {
  return input.replace(/[<>"'&]/g, (match) => ({
    '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;',
  }[match] || match));
}

export function validateEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return emailRegex.test(trimmed);
}

export function validatePasswordStrength(password: string): {
  isValid: boolean;
  checks: { label: string; passed: boolean }[];
} {
  const checks = [
    { label: 'Au moins 8 caracteres', passed: password.length >= 8 },
    { label: 'Une lettre majuscule', passed: /[A-Z]/.test(password) },
    { label: 'Une lettre minuscule', passed: /[a-z]/.test(password) },
    { label: 'Un chiffre', passed: /[0-9]/.test(password) },
    { label: 'Un caractere special', passed: /[^A-Za-z0-9]/.test(password) },
  ];
  return { isValid: checks.every(c => c.passed), checks };
}
