export async function findLoginIdentity(client, username) {
  try {
    const result = await client.execute({
      sql: 'SELECT u.id,u.full_name,u.username,u.role,u.status,c.password_hash FROM identity_users u JOIN identity_credentials c ON c.user_id=u.id WHERE u.username=? COLLATE NOCASE LIMIT 1',
      args: [username],
    });
    return result.rows[0] || null;
  } catch (error) {
    // A legacy installation has no SQL identity schema yet. Unknown credentials
    // must still receive the normal invalid-login response, not an HTTP 500.
    if (/no such table: (?:main\.)?(?:identity_users|identity_credentials)\b/i.test(error.message || '')) return null;
    throw error;
  }
}
