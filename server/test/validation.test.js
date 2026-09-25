const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { v } = require('../dist/utils/validation.js');
const { registerSchema } = require('../dist/auth/validation.js');
const { createEstablishmentSchema } = require('../dist/establishments/validation.js');

describe('Schema Validator', () => {
  test('String schema validates email format and trims', () => {
    const emailSchema = v.string().email();

    const valid = emailSchema.parse('  ADMIN@CAMPUS360.COM ');
    assert.equal(valid.success, true);
    assert.equal(valid.data, 'admin@campus360.com');

    const invalid = emailSchema.parse('not-an-email');
    assert.equal(invalid.success, false);
    assert.ok(invalid.errors && invalid.errors.length > 0);
  });

  test('String schema validates UUID format', () => {
    const uuidSchema = v.string().uuid();

    const valid = uuidSchema.parse('a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d');
    assert.equal(valid.success, true);

    const invalid = uuidSchema.parse('12345-invalid-uuid');
    assert.equal(invalid.success, false);
  });

  test('String schema validates enum values', () => {
    const typeSchema = v.string().enum(['COLLEGE', 'LYCEE']);

    assert.equal(typeSchema.parse('COLLEGE').success, true);
    assert.equal(typeSchema.parse('LYCEE').success, true);
    assert.equal(typeSchema.parse('UNIVERSITE').success, false);
  });

  test('Object schema strictly rejects unknown properties', () => {
    const schema = v.object({
      name: v.string().min(2),
      count: v.number().int().min(0),
    });

    const valid = schema.parse({ name: 'Test', count: 10 });
    assert.equal(valid.success, true);

    const withExtra = schema.parse({
      name: 'Test',
      count: 10,
      admin: true,
    });
    assert.equal(withExtra.success, false);
    assert.ok(withExtra.errors.some((e) => e.field.includes('admin')));
  });

  test('registerSchema and createEstablishmentSchema', () => {
    const regResult = registerSchema.parse({
      email: 'directeur@lycee.cm',
      password: 'StrongPassword123!',
    });
    assert.equal(regResult.success, true);

    const shortPassResult = registerSchema.parse({
      email: 'directeur@lycee.cm',
      password: 'short',
    });
    assert.equal(shortPassResult.success, false);

    const estResult = createEstablishmentSchema.parse({
      name: 'Lycée Bilingue de Yaoundé',
      type: 'LYCEE',
      phone: '+237 600 000 000',
    });
    assert.equal(estResult.success, true);
  });
});
