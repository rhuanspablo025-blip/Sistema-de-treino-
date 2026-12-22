import { resolveAuthenticatedIdentity } from './identity-authorization.mjs';

// SQL identities must not depend on duplicate legacy student documents.
export async function identityDashboardStudents(client, user) {
  const actor = await resolveAuthenticatedIdentity(client, user);
  const personal = actor.role === 'PERSONAL';
  const { rows } = await client.execute({
    sql: `SELECT u.id AS userId, u.full_name AS name, p.student_goal AS goal,
      r.personal_id AS trainerId
      FROM identity_users u
      LEFT JOIN identity_profiles p ON p.user_id=u.id
      LEFT JOIN identity_relationships r ON r.student_id=u.id AND r.status='ACTIVE'
      WHERE u.role='ALUNO' AND u.status='ACTIVE' AND ${personal ? 'r.personal_id=?' : 'u.id=?'}
      ORDER BY u.full_name`,
    args: [actor.id],
  });
  return rows.map(row => ({ userId: row.userId, name: row.name, goal: row.goal || '', trainerId: row.trainerId || null }));
}
