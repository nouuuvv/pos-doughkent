import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateReadablePassword,
  resolveLoginEmail,
  STAFF_EMAIL_DOMAIN,
  validateCreateStaff,
  validateResetPassword,
  validateUpdateStaff,
} from './staff-validator.ts';

describe('staff-validator', () => {
  it('resolves username to internal email and keeps real emails untouched', () => {
    assert.equal(resolveLoginEmail('kasir1'), `kasir1@${STAFF_EMAIL_DOMAIN}`);
    assert.equal(resolveLoginEmail('owner@puridonuts.id'), 'owner@puridonuts.id');
  });

  it('generates 12-char readable password without look-alike characters', () => {
    const pwd = generateReadablePassword(12);
    assert.equal(pwd.length, 12);
    assert.equal(/[0O1lI]/.test(pwd), false);
  });

  it('validates createStaff input', () => {
    const ok = validateCreateStaff({
      fullName: 'Rina Kasir',
      username: 'rina.kasir',
      role: 'cashier',
      phone: '08123456789',
      password: 'Password12',
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.data?.username, 'rina.kasir');

    const bad = validateCreateStaff({
      fullName: 'A',
      username: 'bad user!',
      role: 'cashier',
      password: '123',
    });
    assert.equal(bad.valid, false);
    assert.ok(bad.fieldErrors.fullName);
    assert.ok(bad.fieldErrors.username);
    assert.ok(bad.fieldErrors.password);
  });

  it('validates updateStaff and resetPassword', () => {
    assert.equal(
      validateUpdateStaff({ id: 'u1', fullName: 'Budi', role: 'manager', phone: '' }).valid,
      true
    );
    assert.equal(validateResetPassword('short').valid, false);
    assert.equal(validateResetPassword('longenough1').valid, true);
  });
});
