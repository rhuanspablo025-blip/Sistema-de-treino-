import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import store from '../lib/turso-document-store.cjs';
import { saveHistoryRecord } from '../lib/workout-history-store.mjs';

test('lost-response retry persists one history record; conflicting payloads and other actors are denied', async () => {
  const client = createClient({ url: 'file::memory:' });
  try {
    await store.initializeSchema(client);
    const database = store.createTursoDatabase(client, 'file::memory:');
    const record = { id: 'generated', studentId: 'student', workoutId: 'workout', exerciseId: 'exercise', sets: [{ series: 1, repetitions: 12, load: 20 }], observations: '', date: new Date() };
    const first = await saveHistoryRecord(database, record, 'request', 'student');
    const retry = await saveHistoryRecord(database, { ...record, id: 'another', date: new Date() }, 'request', 'student');
    assert.equal(first.created, true);
    assert.equal(retry.created, false);
    assert.equal(first.record.id, retry.record.id);
    assert.equal(await database.collection('workout_history').countDocuments({}), 1);
    await assert.rejects(saveHistoryRecord(database, { ...record, sets: [] }, 'request', 'student'), { status: 409 });
    await assert.rejects(saveHistoryRecord(database, record, 'request', 'another-student'), { status: 409 });
    assert.equal(await database.collection('workout_history').countDocuments({}), 1);
  } finally { client.close(); }
});

test('history and audit commit together and a failure rolls back both before a safe retry', async () => {
  const client = createClient({ url: 'file::memory:' });
  try {
    await store.initializeSchema(client);
    const database = store.createTursoDatabase(client, 'file::memory:');
    const record = { id: 'record', studentId: 'student', workoutId: 'workout', exerciseId: 'exercise', sets: [{ series: 1, repetitions: 10, load: 20 }], observations: '' };
    const audit = (saved, session) => database.collection('audit_logs').insertOne({ id: 'audit', resourceId: saved.id }, { session });
    await assert.rejects(saveHistoryRecord(database, record, 'request', 'student', async (...args) => { await audit(...args); throw new Error('audit failure'); }), /audit failure/);
    assert.equal(await database.collection('workout_history').countDocuments({}), 0);
    assert.equal(await database.collection('audit_logs').countDocuments({}), 0);
    await saveHistoryRecord(database, record, 'request', 'student', audit);
    await saveHistoryRecord(database, record, 'request', 'student', audit);
    assert.equal(await database.collection('workout_history').countDocuments({}), 1);
    assert.equal(await database.collection('audit_logs').countDocuments({}), 1);
  } finally { client.close(); }
});
