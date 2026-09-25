import argon2 from 'argon2';

export interface PasswordValidationResult {
  valid: boolean;
  message?: string;
}

/**
 * Valide la robustesse du mot de passe selon les standards de sécurité actuels.
 * Au moins 8 caractères, une majuscule, une minuscule, un chiffre.
 */
export function validatePasswordStrength(password: string): PasswordValidationResult {
  if (typeof password !== 'string' || password.length < 8) {
    return {
      valid: false,
      message: 'Le mot de passe doit comporter au moins 8 caractères.',
    };
  }

  if (password.length > 128) {
    return {
      valid: false,
      message: 'Le mot de passe ne peut pas dépasser 128 caractères.',
    };
  }

  if (!/[a-z]/.test(password)) {
    return {
      valid: false,
      message: 'Le mot de passe doit contenir au moins une lettre minuscule.',
    };
  }

  if (!/[A-Z]/.test(password)) {
    return {
      valid: false,
      message: 'Le mot de passe doit contenir au moins une lettre majuscule.',
    };
  }

  if (!/[0-9]/.test(password)) {
    return {
      valid: false,
      message: 'Le mot de passe doit contenir au moins un chiffre.',
    };
  }

  return { valid: true };
}

/**
 * Hache un mot de passe de façon sécurisée avec Argon2id.
 */
export async function hashPassword(plainText: string): Promise<string> {
  return argon2.hash(plainText, {
    type: argon2.argon2id,
    memoryCost: 65536, // 64 MB
    timeCost: 3,
    parallelism: 1,
  });
}

/**
 * Vérifie un mot de passe en clair par rapport à son empreinte Argon2.
 */
export async function verifyPassword(hash: string, plainText: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainText);
  } catch {
    return false;
  }
}
