import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import { findLoginIdentity } from '../lib/identity-login.mjs';

test('legacy database without SQL identity tables treats an unknown login normally', async () => {
  const client = createClient({ url: 'file::memory:' });
  try { assert.equal(await findLoginIdentity(client, 'unknown'), null); }
  finally { client.close(); }
});

test('identity login does not swallow database outages', async () => {
  await assert.rejects(findLoginIdentity({ execute: async () => { throw new Error('database offline'); } }, 'unknown'), /database offline/);
});
