import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import { migrateIdentitySchema } from '../lib/identity-schema.mjs';
import { identityDashboardStudents } from '../lib/dashboard-students.mjs';

test('SQL-only students appear in their own dashboard and only their active Personal dashboard', async () => {
  const client = createClient({ url: 'file::memory:' });
  try {
    await migrateIdentitySchema(client);
    for (const [id, role, mode] of [['personal-a', 'PERSONAL', null], ['personal-b', 'PERSONAL', null], ['student-a', 'ALUNO', 'LINKED'], ['student-b', 'ALUNO', 'INDEPENDENT']]) {
      await client.execute({
        sql: 'INSERT INTO identity_users(id,role,student_mode,username,full_name,email_normalized,phone_e164,cpf_ciphertext,cpf_nonce,cpf_tag,cpf_lookup_hmac,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        args: [id, role, mode, id, `Name ${id}`, `${id}@example.com`, id, 'fixture', 'fixture', 'fixture', id, 'ACTIVE', '2026-12-22', '2026-12-22'],
      });
    }
    await client.execute("INSERT INTO identity_relationships(id,personal_id,student_id,status,created_at,updated_at) VALUES('relationship','personal-a','student-a','ACTIVE','2026-12-22','2026-12-22')");
    const students = id => identityDashboardStudents(client, { id, identityV2: true });
    assert.deepEqual((await students('student-a')).map(row => row.userId), ['student-a']);
    assert.deepEqual((await students('personal-a')).map(row => row.userId), ['student-a']);
    assert.deepEqual(await students('personal-b'), []);
    assert.equal((await students('student-b'))[0].trainerId, null);
    await client.execute("UPDATE identity_relationships SET status='SUSPENDED'");
    assert.deepEqual(await students('personal-a'), []);
    assert.equal((await students('student-a'))[0].trainerId, null);
    await client.execute("UPDATE identity_users SET status='BLOCKED' WHERE id='personal-a'");
    await assert.rejects(students('personal-a'), { status: 403 });
  } finally { client.close(); }
});
