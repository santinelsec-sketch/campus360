const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const {
  ALL_ACCOUNT_STATES,
  canTransition,
  assertTransition,
  isAccountState,
} = require('../dist/auth/account-state.js');
const {
  createActivationToken,
  hashActivationToken,
  isActivationTokenUsable,
} = require('../dist/auth/activation-token.js');
const {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
} = require('../dist/security/password.js');

describe('Account States and Transitions', () => {
  test('ALL_ACCOUNT_STATES contains all required 8 states', () => {
    const expectedStates = [
      'PENDING_EMAIL',
      'EMAIL_CONFIRMED',
      'PENDING_PAYMENT',
      'PAYMENT_CONFIRMED',
      'ACTIVE',
      'EXPIRED',
      'SUSPENDED',
      'CANCELLED',
    ];

    assert.equal(ALL_ACCOUNT_STATES.length, 8);
    for (const state of expectedStates) {
      assert.ok(ALL_ACCOUNT_STATES.includes(state), `Missing state: ${state}`);
      assert.ok(isAccountState(state));
    }
    assert.equal(isAccountState('INVALID_STATE'), false);
  });

  test('canTransition allows legitimate transitions', () => {
    assert.ok(canTransition('PENDING_EMAIL', 'EMAIL_CONFIRMED'));
    assert.ok(canTransition('PENDING_EMAIL', 'CANCELLED'));
    assert.ok(canTransition('EMAIL_CONFIRMED', 'PENDING_PAYMENT'));
    assert.ok(canTransition('PENDING_PAYMENT', 'PAYMENT_CONFIRMED'));
    assert.ok(canTransition('PAYMENT_CONFIRMED', 'ACTIVE'));
    assert.ok(canTransition('ACTIVE', 'EXPIRED'));
    assert.ok(canTransition('ACTIVE', 'SUSPENDED'));
    assert.ok(canTransition('EXPIRED', 'PENDING_PAYMENT'));
    assert.ok(canTransition('SUSPENDED', 'ACTIVE'));
  });

  test('canTransition rejects illegal transitions', () => {
    assert.equal(canTransition('PENDING_EMAIL', 'ACTIVE'), false);
    assert.equal(canTransition('CANCELLED', 'ACTIVE'), false);
    assert.equal(canTransition('ACTIVE', 'PENDING_EMAIL'), false);
    assert.throws(() => assertTransition('PENDING_EMAIL', 'ACTIVE'), /Transition d'état de compte interdite/);
  });
});

describe('Activation Token', () => {
  test('createActivationToken produces 32-byte base64url token with 15min TTL', () => {
    const before = Date.now();
    const { token, record } = createActivationToken();
    const after = Date.now();

    assert.ok(token && token.length >= 40);
    assert.equal(record.tokenHash, hashActivationToken(token));
    assert.ok(record.expiresAt.getTime() >= before + 15 * 60 * 1000 - 1000);
    assert.ok(record.expiresAt.getTime() <= after + 15 * 60 * 1000 + 1000);

    assert.ok(isActivationTokenUsable(record, token));
  });

  test('isActivationTokenUsable rejects expired or used tokens', () => {
    const { token, record } = createActivationToken();

    assert.equal(isActivationTokenUsable({ ...record, usedAt: new Date() }, token), false);

    const expiredRecord = {
      ...record,
      expiresAt: new Date(Date.now() - 1000),
    };
    assert.equal(isActivationTokenUsable(expiredRecord, token), false);

    assert.equal(isActivationTokenUsable(record, 'wrong-token-value'), false);
  });
});

describe('Password Security and Hashing', () => {
  test('validatePasswordStrength checks complexity', () => {
    assert.equal(validatePasswordStrength('short').valid, false);
    assert.equal(validatePasswordStrength('alllowercase123').valid, false);
    assert.equal(validatePasswordStrength('ALLUPPERCASE123').valid, false);
    assert.equal(validatePasswordStrength('NoNumbersHere!').valid, false);
    assert.equal(validatePasswordStrength('StrongPass123!').valid, true);
  });

  test('hashPassword with Argon2 and verifyPassword', async () => {
    const pass = 'CampusSecure2026!';
    const hash = await hashPassword(pass);

    assert.ok(hash.startsWith('$argon2id$'));
    assert.notEqual(hash, pass);

    const valid = await verifyPassword(hash, pass);
    assert.equal(valid, true);

    const invalid = await verifyPassword(hash, 'WrongPassword123');
    assert.equal(invalid, false);
  });
});
