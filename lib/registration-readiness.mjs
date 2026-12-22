const required = [
  'TURSO_DATABASE_URL', 'SESSION_SECRET', 'RESEND_API_KEY', 'IDENTITY_EMAIL_FROM',
  'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER',
  'CPF_VERIFICATION_URL', 'CPF_VERIFICATION_TOKEN',
  'IDENTITY_ENCRYPTION_KEY', 'CPF_LOOKUP_HMAC_KEY', 'OTP_HMAC_KEY',
];

export function registrationConfiguration(env = process.env) {
  const missing = required.filter(name => !env[name]?.trim());
  if (env.TURSO_DATABASE_URL && !env.TURSO_DATABASE_URL.startsWith('file:') && !env.TURSO_AUTH_TOKEN?.trim()) missing.push('TURSO_AUTH_TOKEN');
  if (env.SESSION_SECRET && Buffer.byteLength(env.SESSION_SECRET, 'utf8') < 32) missing.push('SESSION_SECRET');
  if (env.OTP_HMAC_KEY && Buffer.byteLength(env.OTP_HMAC_KEY, 'utf8') < 32) missing.push('OTP_HMAC_KEY');
  for (const name of ['IDENTITY_ENCRYPTION_KEY', 'CPF_LOOKUP_HMAC_KEY']) {
    const value = env[name] || '';
    if (value && Buffer.from(value, /^[a-f\d]{64}$/i.test(value) ? 'hex' : 'base64').length !== 32) missing.push(name);
  }
  try { if (new URL(env.CPF_VERIFICATION_URL).protocol !== 'https:') missing.push('CPF_VERIFICATION_URL'); }
  catch { missing.push('CPF_VERIFICATION_URL'); }
  return { ready: missing.length === 0, missing: [...new Set(missing)] };
}

export async function registrationAvailable(getClient, env = process.env) {
  if (!registrationConfiguration(env).ready) return false;
  try {
    const client = await getClient();
    const { rows } = await client.execute("SELECT key FROM identity_schema_migrations WHERE key='identity_v2_001'");
    return rows.length === 1;
  } catch { return false; }
}
