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

export function generateVerificationCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function sanitizeString(input: string): string {
  return input.replace(/[<>"'&]/g, (match) => ({
    '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;',
  }[match] || match));
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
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
