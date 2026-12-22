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
