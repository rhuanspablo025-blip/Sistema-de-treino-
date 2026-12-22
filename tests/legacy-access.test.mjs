import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import store from '../lib/turso-document-store.cjs';
import { legacyStudentFilter, legacyAccountFilter, canReadLegacyStudent, managesLegacyRecord, canManageLegacyAccount } from '../lib/legacy-access.mjs';

const adminA = { id: 'admin-a', role: 'admin' }, adminB = { id: 'admin-b', role: 'admin' };
const studentA = { userId: 'student-a', active: true, ownerAdminId: 'admin-a', trainerId: 'trainer-a' };
const owner = { id: 'owner', role: 'SUPER_ADMIN', username: 'rhuanspablo025' };

test('admin access requires ownership or an explicit matching tenant; missing ownership grants no access', () => {
  assert.equal(canReadLegacyStudent(adminA, studentA), true);
  assert.equal(canReadLegacyStudent(adminB, studentA), false);
  assert.equal(canReadLegacyStudent(adminA, { userId: 'legacy-unassigned', active: true }), false);
  assert.equal(managesLegacyRecord({ ...adminA, tenantId: 'unit-a' }, { tenantId: 'unit-a' }), true);
  assert.equal(managesLegacyRecord({ ...adminA, tenantId: 'unit-a' }, { tenantId: 'unit-b' }), false);
  assert.equal(canReadLegacyStudent(owner, studentA), true);
  assert.equal(canReadLegacyStudent({ ...owner, username: 'another' }, studentA), false);
  assert.equal(canReadLegacyStudent({ id: 'dev', role: 'dev' }, studentA), false);
});

test('student self-access and assigned trainer access remain available without admin privileges', () => {
  assert.equal(canReadLegacyStudent({ id: 'student-a', role: 'student' }, studentA), true);
  assert.equal(canReadLegacyStudent({ id: 'student-b', role: 'student' }, studentA), false);
  assert.equal(canReadLegacyStudent({ id: 'trainer-a', role: 'trainer' }, studentA), true);
  assert.equal(canReadLegacyStudent({ id: 'trainer-b', role: 'trainer' }, studentA), false);
  assert.equal(canReadLegacyStudent(adminA, { ...studentA, active: false }), false);
  assert.equal(canReadLegacyStudent({ ...adminA, identityV2: true }, studentA), false);
  assert.equal(canManageLegacyAccount(adminA, { id: 'student-a', role: 'student', ownerAdminId: 'admin-b' }), false);
  assert.equal(canManageLegacyAccount(adminA, adminA), true);
  assert.equal(canManageLegacyAccount(owner, owner), false);
});

test('Turso list filters isolate two units and retain the assigned trainer directory', async () => {
  const client = createClient({ url: 'file::memory:' });
  try {
    await store.initializeSchema(client);
    const db = store.createTursoDatabase(client, 'file::memory:');
    await db.collection('students').insertOne({ id: 'a', ...studentA });
    await db.collection('students').insertOne({ id: 'b', userId: 'student-b', active: true, ownerAdminId: 'admin-b' });
    assert.deepEqual((await db.collection('students').find(legacyStudentFilter(adminA)).toArray()).map(row => row.userId), ['student-a']);
    assert.deepEqual((await db.collection('students').find(legacyStudentFilter(adminB)).toArray()).map(row => row.userId), ['student-b']);
    assert.equal((await db.collection('students').find(legacyStudentFilter({ id: 'trainer-a', role: 'trainer' })).toArray()).length, 1);
    assert.equal((await db.collection('students').find(legacyStudentFilter(owner)).toArray()).length, 2);
    await db.collection('users').insertOne({ ...adminA });
    await db.collection('users').insertOne({ id: 'student-a', role: 'student', ownerAdminId: 'admin-a' });
    await db.collection('users').insertOne({ ...adminB });
    assert.deepEqual((await db.collection('users').find(legacyAccountFilter(adminA)).toArray()).map(row => row.id).sort(), ['admin-a', 'student-a']);
  } finally { client.close(); }
});
