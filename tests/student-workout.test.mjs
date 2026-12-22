import test from 'node:test';
import assert from 'node:assert/strict';
import { loadStudentWorkout, selectWorkout, performedLoads } from '../lib/student-workout.mjs';

test('student opens the current weekday, can select another day, and retains a rest day', () => {
  const days = [{ id: 'a', dayOfWeek: 'monday' }, { id: 'b', dayOfWeek: 'tuesday' }, { id: 'rest', dayOfWeek: 'wednesday', isRestDay: true }];
  assert.equal(selectWorkout(days, '', new Date(2026, 11, 22)).id, 'b');
  assert.equal(selectWorkout(days, 'a', new Date(2026, 11, 22)).id, 'a');
  assert.equal(selectWorkout(days, '', new Date(2026, 11, 23)).id, 'rest');
  assert.equal(selectWorkout([], ''), null);
});

test('measurements remain available before the first workout plan', async () => {
  const called = [];
  const data = await loadStudentWorkout('student', '', async path => {
    called.push(path);
    return Response.json(path.includes('measurements') ? { measurements: [{ weight: 80 }] } : { plans: [] });
  });
  assert.equal(data.plan, null);
  assert.equal(data.measurements[0].weight, 80);
  assert.equal(called.length, 2);
});

test('requested workout loads its own exercises and history, not the first weekday', async () => {
  const paths = [];
  const data = await loadStudentWorkout('student', 'b', async path => {
    paths.push(path);
    if (path.startsWith('/api/workout-plans')) return Response.json({ plans: [{ id: 'plan', active: true }] });
    if (path.startsWith('/api/body-measurements')) return Response.json({ measurements: [] });
    if (path.startsWith('/api/workouts?')) return Response.json({ workouts: [{ id: 'a' }, { id: 'b' }] });
    if (path.startsWith('/api/workout-exercises')) return Response.json({ exercises: [{ id: 'prescription' }] });
    return Response.json({ history: [{ id: 'record' }] });
  });
  assert.equal(data.workout.id, 'b');
  assert.ok(paths.some(path => path.endsWith('workoutId=b')));
  assert.equal(data.exercises[0].id, 'prescription');
});

test('a failed history request is not presented as an empty successful workout', async () => {
  await assert.rejects(loadStudentWorkout('student', '', async () => Response.json({ error: 'Falha de conexão.' }, { status: 503 })), /Falha de conexão/);
});

test('load chart sorts actual observations chronologically and excludes unrelated or future records', () => {
  const history = [
    { exerciseId: 'a', date: '2026-12-22', sets: [{ load: 30 }] },
    { exerciseId: 'a', date: '2026-12-21', sets: [{ load: 20 }] },
    { exerciseId: 'b', date: '2026-12-22', sets: [{ load: 99 }] },
    { exerciseId: 'a', date: '2027-01-01', sets: [{ load: 50 }] },
  ];
  assert.deepEqual(performedLoads(history, 'a', 7, Date.parse('2026-12-22T12:00:00Z')), [20, 30]);
});
