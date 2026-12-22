import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:net';
import { createClient } from '@libsql/client';
import bcrypt from 'bcryptjs';
import store from '../lib/turso-document-store.cjs';

// Runs only against an isolated temporary SQLite database, never production.
const directory = await mkdtemp(join(tmpdir(), 'atlasfit-smoke-'));
const databaseUrl = `file:${join(directory, 'smoke.db')}`;
const password = `Smoke-${randomBytes(16).toString('hex')}`;
const ids = Object.fromEntries(['trainer', 'student', 'outsider', 'blocked', 'exercise', 'admina', 'adminb', 'orphan'].map(name => [name, randomUUID()]));
let server;
try {
  const client = createClient({ url: databaseUrl });
  try {
    await store.initializeSchema(client);
    const db = store.createTursoDatabase(client, databaseUrl);
    const passwordHash = await bcrypt.hash(password, 4);
    for (const [name, role] of [['trainer', 'trainer'], ['student', 'student'], ['outsider', 'student'], ['blocked', 'student'], ['admina', 'admin'], ['adminb', 'admin']]) {
      await db.collection('users').insertOne({ id: ids[name], name, username: name, role, ownerAdminId: ['trainer', 'student'].includes(name) ? ids.admina : name === 'outsider' ? ids.adminb : null, active: true, passwordHash, createdAt: new Date() });
    }
    for (const name of ['student', 'outsider']) await db.collection('students').insertOne({ id: randomUUID(), userId: ids[name], name, active: true, ownerAdminId: name === 'student' ? ids.admina : ids.adminb, trainerId: name === 'student' ? ids.trainer : randomUUID() });
    await db.collection('students').insertOne({ id: ids.orphan, userId: ids.orphan, name: 'Aluno sem login', active: true, ownerAdminId: ids.adminb });
    await db.collection('trainers').insertOne({ id: ids.trainer, userId: ids.trainer, name: 'trainer', active: true, ownerAdminId: ids.admina });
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
  const admina = await login('admina');
  const adminb = await login('adminb');
  const blocked = await login('blocked');
  const blockedDashboard = await request('/api/dashboard', blocked);
  assert.equal(blockedDashboard.body.currentUser.financialAccess.blocked, true);
  assert.deepEqual(blockedDashboard.body.workouts, []);
  assert.equal((await request('/api/workout-plans', blocked)).response.status, 423);
  assert.equal((await request('/api/finance/my-account', blocked)).response.status, 200);
  assert.equal((await request('/api/users', blocked)).response.status, 423);
  assert.deepEqual((await request('/api/dashboard', admina)).body.students.map(row => row.id), [ids.student]);
  assert.ok(!(await request('/api/users', admina)).body.users.some(row => row.id === ids.outsider || row.id === ids.orphan || row.id === ids.adminb));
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
  assert.equal((await request(`/api/workout-plans/${planId}`, admina)).response.status, 200);
  assert.equal((await request(`/api/workout-plans/${planId}`, adminb)).response.status, 404);
  assert.equal((await request('/api/workout-plans', adminb, { ...prescription, id: planId }, 'PUT')).response.status, 403);
  assert.equal((await request(`/api/workout-plans?id=${planId}`, adminb, { confirmPassword: password }, 'DELETE')).response.status, 403);
  assert.deepEqual((await request(`/api/workout-plans?studentId=${ids.student}`, adminb)).body.plans, []);
  assert.equal((await request(`/api/workouts?workoutPlanId=${planId}`, adminb)).response.status, 404);
  assert.equal((await request(`/api/workout-exercises?workoutId=${workoutId}`, adminb)).response.status, 403);
  assert.equal((await request(`/api/body-measurements?studentId=${ids.student}`, adminb)).response.status, 403);
  const edit = { id: ids.student, name: 'student', username: 'student', role: 'student', trainerId: ids.trainer };
  assert.equal((await request('/api/users', adminb, edit, 'PATCH')).response.status, 404);
  assert.equal((await request(`/api/users?id=${ids.student}`, adminb, undefined, 'DELETE')).response.status, 404);
  assert.equal((await request('/api/users', admina, { ...edit, ownerAdminId: ids.adminb }, 'PATCH')).response.status, 200);
  assert.equal((await request('/api/users', admina)).body.users.find(row => row.id === ids.student).ownerAdminId, ids.admina);
  assert.equal((await request('/api/users', admina, { ...edit, id: ids.orphan, username: 'orphan', password, confirmPassword: password }, 'PATCH')).response.status, 404);
  const restore = { ...edit, id: ids.orphan, username: 'orphan', password, confirmPassword: password };
  assert.equal((await request('/api/users', adminb, restore, 'PATCH')).response.status, 403);
  assert.equal((await request('/api/auth/login', '', { username: 'orphan', password })).response.status, 401);
  assert.equal((await request('/api/users', adminb, { ...restore, trainerId: 'avulso' }, 'PATCH')).response.status, 201);
  assert.equal((await request('/api/users', adminb, { name: 'New student', username: 'new_student', role: 'student', trainerId: ids.trainer, password, confirmPassword: password })).response.status, 403);
  assert.equal((await request('/api/users', admina, { name: 'Dev', username: 'new_dev', role: 'dev', password, confirmPassword: password })).response.status, 403);
  assert.equal((await request('/api/workout-plans', student, { ...prescription, id: planId }, 'PUT')).response.status, 403);
  const ownPlans = await request(`/api/workout-plans?studentId=${ids.student}`, student);
  assert.ok(ownPlans.body.plans.some(plan => plan.id === planId));
  assert.equal((await request(`/api/workouts?workoutPlanId=${planId}`, outsider)).response.status, 404);
  assert.equal((await request(`/api/workout-history?studentId=${ids.student}`, outsider)).response.status, 403);

  const performed = { requestId: randomUUID(), studentId: ids.student, workoutId, exerciseId: ids.exercise, sets: [{ repetitions: 12, load: 20 }, { repetitions: 10, load: 22.5 }, { repetitions: 8, load: 25 }], observations: '' };
  assert.equal((await request('/api/workout-history', adminb, performed)).response.status, 403);
  assert.equal((await request(`/api/workout-history?studentId=${ids.student}`, adminb)).response.status, 403);
  assert.equal((await request('/api/workout-history', student, performed)).response.status, 201);
  assert.equal((await request('/api/workout-history', student, performed)).response.status, 200);
  assert.equal((await request(`/api/workout-history?studentId=${ids.student}`, student)).body.history.length, 1);
  assert.deepEqual((await request(`/api/workout-history?studentId=${ids.student}`, student)).body.history[0].sets.map(({ repetitions, load }) => ({ repetitions, load })), performed.sets);
  assert.equal((await request('/api/body-measurements', student, { weight: 80 })).response.status, 201);
  assert.equal((await request('/api/body-measurements', student)).body.measurements[0].weight, 80);
  assert.equal((await request('/api/identity/availability')).body.available, false);
  const logout = await request('/api/auth/logout', student, {});
  assert.equal(logout.response.status, 200);
  assert.match(logout.response.headers.get('set-cookie'), /Max-Age=0/);
  if (process.argv.includes('--browser')) {
    const { chromium } = createRequire(import.meta.url)('playwright');
    const browserPlan = await request('/api/workout-plans', trainer, {
      ...prescription, name: 'Ficha interativa',
      days: [{ dayOfWeek: 'tuesday', name: 'Treino interativo', exercises: [{ exerciseId: ids.exercise, sets: 3, repetitions: '8–12', load: 20, rest: 60 }] }],
    });
    assert.equal(browserPlan.response.status, 201);
    const browserWorkoutId = browserPlan.body.days[0].id;
    const browser = await chromium.launch({ ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}), args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
      await page.goto(`${base}/login`);
      await page.locator('input[name="username"]').fill('student');
      await page.locator('input[name="password"]').fill(password);
      await page.getByRole('button', { name: 'Entrar', exact: true }).click();
      await page.waitForURL(`${base}/`);
      await page.locator('.workout-day-selector select').selectOption(browserWorkoutId);
      await page.getByLabel('Repetições da série 1', { exact: true }).fill('12');
      await page.getByLabel('Repetições da série 2', { exact: true }).fill('10');
      await page.getByLabel('Repetições da série 3', { exact: true }).fill('8');
      await page.getByLabel('Carga da série 1 em kg', { exact: true }).fill('20');
      await page.getByLabel('Carga da série 2 em kg', { exact: true }).fill('22,5');
      await page.getByLabel('Carga da série 3 em kg', { exact: true }).fill('25');
      await page.getByRole('button', { name: 'Marcar como concluído', exact: true }).click();
      await page.getByRole('button', { name: '✓ Exercício concluído', exact: true }).waitFor();
      assert.deepEqual((await request(`/api/workout-history?studentId=${ids.student}&workoutId=${browserWorkoutId}`, student)).body.history[0].sets.map(({ repetitions, load }) => ({ repetitions, load })), performed.sets);
      await page.reload();
      await page.getByRole('button', { name: '✓ Exercício concluído', exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'Mobile page must not overflow horizontally.');
      assert.deepEqual(errors, [], 'Student flow must not throw browser exceptions.');
      console.log('Browser smoke passed at 390×844: login, weekday selection, distinct performed sets, persistence after reload and no horizontal overflow.');
    } finally { await browser.close(); }
  }
  console.log('HTTP smoke passed: login, role isolation, prescription, protected edits, history retry, measurements, signup availability and logout.');
} finally {
  if (server && server.exitCode === null) {
    server.kill('SIGTERM');
    await once(server, 'exit');
  }
  await rm(directory, { recursive: true, force: true });
}
