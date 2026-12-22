import test from 'node:test';
import assert from 'node:assert/strict';
import { registrationAvailable, registrationConfiguration } from '../lib/registration-readiness.mjs';

const configured = {
  TURSO_DATABASE_URL: 'file::memory:', SESSION_SECRET: 's'.repeat(32), RESEND_API_KEY: 'test', IDENTITY_EMAIL_FROM: 'test@example.com',
  TWILIO_ACCOUNT_SID: 'test', TWILIO_AUTH_TOKEN: 'test', TWILIO_FROM_NUMBER: '+5511999999999',
  CPF_VERIFICATION_URL: 'https://example.com/verify', CPF_VERIFICATION_TOKEN: 'test',
  IDENTITY_ENCRYPTION_KEY: 'ab'.repeat(32), CPF_LOOKUP_HMAC_KEY: 'cd'.repeat(32), OTP_HMAC_KEY: 'o'.repeat(32),
};

test('unconfigured signup stops before database access or collecting personal information', async () => {
  let connections = 0;
  assert.equal(await registrationAvailable(async () => { connections++; }, {}), false);
  assert.equal(connections, 0);
  assert.equal(registrationConfiguration(configured).ready, true);
  assert.equal(registrationConfiguration({ ...configured, TWILIO_AUTH_TOKEN: '' }).ready, false);
  assert.equal(registrationConfiguration({ ...configured, CPF_VERIFICATION_URL: 'http://example.com' }).ready, false);
});

test('configured signup still requires a reachable database and the identity migration', async () => {
  assert.equal(await registrationAvailable(async () => ({ execute: async () => ({ rows: [] }) }), configured), false);
  assert.equal(await registrationAvailable(async () => { throw new Error('Offline'); }, configured), false);
  assert.equal(await registrationAvailable(async () => ({ execute: async () => ({ rows: [{ key: 'identity_v2_001' }] }) }), configured), true);
});
