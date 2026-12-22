import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:net';
import { createClient } from '@libsql/client';
import bcrypt from 'bcryptjs';
import store from '../lib/turso-document-store.cjs';

// Runs only against an isolated temporary SQLite database, never production.
const directory = await mkdtemp(join(tmpdir(), 'atlasfit-smoke-'));
const databaseUrl = `file:${join(directory, 'smoke.db')}`;
const password = `Smoke-${randomBytes(16).toString('hex')}`;
const ids = Object.fromEntries(['trainer', 'student', 'outsider', 'blocked', 'exercise'].map(name => [name, randomUUID()]));
let server;
try {
  const client = createClient({ url: databaseUrl });
  try {
    await store.initializeSchema(client);
    const db = store.createTursoDatabase(client, databaseUrl);
    const passwordHash = await bcrypt.hash(password, 4);
    for (const [name, role] of [['trainer', 'trainer'], ['student', 'student'], ['outsider', 'student'], ['blocked', 'student']]) {
      await db.collection('users').insertOne({ id: ids[name], name, username: name, role, active: true, passwordHash, createdAt: new Date() });
    }
    for (const name of ['student', 'outsider']) await db.collection('students').insertOne({ id: randomUUID(), userId: ids[name], name, active: true, trainerId: name === 'student' ? ids.trainer : randomUUID() });
    await db.collection('exercises').insertOne({ id: ids.exercise, name: 'Smoke exercise', nameKey: 'smoke exercise', active: true });
    await db.collection('access_blocks').insertOne({ id: randomUUID(), userId: ids.blocked, status: 'ACTIVE', level: 'TOTAL', endsAt: null });
  } finally { client.close(); }

  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', String(port)], {
    env: { ...process.env, TURSO_DATABASE_URL: databaseUrl, TURSO_AUTH_TOKEN: '', SESSION_SECRET: randomBytes(32).toString('hex'), RESEND_API_KEY: '', NEXT_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  server.stdout.on('data', chunk => { logs += chunk; });
  server.stderr.on('data', chunk => { logs += chunk; });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(`${base}/login`)).ok) { ready = true; break; } } catch { /* Waiting for local startup. */ }
    if (server.exitCode !== null) throw new Error(`Local server stopped: ${logs}`);
    await delay(200);
  }
  assert.ok(ready, 'Local production server did not start.');
  const request = async (path, cookie = '', body, method = body ? 'POST' : 'GET') => {
    const response = await fetch(base + path, { method, headers: { Cookie: cookie, 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });
    return { response, body: await response.json() };
  };
  const login = async username => {
    const { response } = await request('/api/auth/login', '', { username, password });
    assert.equal(response.status, 200, `${username} login`);
    assert.match(response.headers.get('set-cookie'), /HttpOnly/i);
    return response.headers.get('set-cookie').split(';')[0];
  };
  assert.equal((await request('/api/dashboard')).response.status, 401);
  assert.equal((await request('/api/auth/login', '', { username: 'nonexistent', password })).response.status, 401);
  const trainer = await login('trainer');
  const student = await login('student');
  const outsider = await login('outsider');
  const blocked = await login('blocked');
  const blockedDashboard = await request('/api/dashboard', blocked);
  assert.equal(blockedDashboard.body.currentUser.financialAccess.blocked, true);
  assert.deepEqual(blockedDashboard.body.workouts, []);
  assert.equal((await request('/api/workout-plans', blocked)).response.status, 423);
  assert.equal((await request('/api/finance/my-account', blocked)).response.status, 200);
  const dashboard = await request('/api/dashboard', trainer);
  assert.equal(dashboard.response.status, 200);
  assert.deepEqual(dashboard.body.students.map(row => row.id), [ids.student]);

  const prescription = {
    studentId: ids.student, name: 'Ficha de homologação', objective: 'Hipertrofia', level: 'Iniciante', confirmPassword: password,
    days: [{ dayOfWeek: 'tuesday', name: 'Treino B', exercises: [{ exerciseId: ids.exercise, sets: 3, repetitions: '12', load: 20, rest: 60 }] }, { dayOfWeek: 'wednesday', name: 'Descanso', isRestDay: true, exercises: [] }],
  };
  const created = await request('/api/workout-plans', trainer, prescription);
  assert.equal(created.response.status, 201, JSON.stringify(created.body));
  const planId = created.body.plan.id;
  const workoutId = created.body.days.find(day => !day.isRestDay).id;
  assert.equal((await request('/api/workout-plans', student, { ...prescription, id: planId }, 'PUT')).response.status, 403);
  const ownPlans = await request(`/api/workout-plans?studentId=${ids.student}`, student);
  assert.ok(ownPlans.body.plans.some(plan => plan.id === planId));
  assert.equal((await request(`/api/workouts?workoutPlanId=${planId}`, outsider)).response.status, 404);
  assert.equal((await request(`/api/workout-history?studentId=${ids.student}`, outsider)).response.status, 403);

  const performed = { requestId: randomUUID(), studentId: ids.student, workoutId, exerciseId: ids.exercise, sets: [{ repetitions: 12, load: 20 }], observations: '' };
  assert.equal((await request('/api/workout-history', student, performed)).response.status, 201);
  assert.equal((await request('/api/workout-history', student, performed)).response.status, 200);
  assert.equal((await request(`/api/workout-history?studentId=${ids.student}`, student)).body.history.length, 1);
  assert.equal((await request('/api/body-measurements', student, { weight: 80 })).response.status, 201);
  assert.equal((await request('/api/body-measurements', student)).body.measurements[0].weight, 80);
  assert.equal((await request('/api/identity/availability')).body.available, false);
  const logout = await request('/api/auth/logout', student, {});
  assert.equal(logout.response.status, 200);
  assert.match(logout.response.headers.get('set-cookie'), /Max-Age=0/);
  console.log('HTTP smoke passed: login, role isolation, prescription, protected edits, history retry, measurements, signup availability and logout.');
} finally {
  if (server && server.exitCode === null) {
    server.kill('SIGTERM');
    await once(server, 'exit');
  }
  await rm(directory, { recursive: true, force: true });
}
