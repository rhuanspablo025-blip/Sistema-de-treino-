import { isSuperAdmin } from './roles.js';
import { rolesFor } from './user-roles.js';

export function managesLegacyRecord(user, record) {
  if (!user || user.identityV2 || !record) return false;
  if (isSuperAdmin(user)) return true;
  if (!rolesFor(user).has('admin')) return false;
  return record.ownerAdminId === user.id || Boolean(user.tenantId && record.tenantId === user.tenantId);
}

export function legacyStudentFilter(user, { activeOnly = true } = {}) {
  const base = activeOnly ? { active: true } : {};
  if (user?.identityV2) return { ...base, userId: { $in: [] } };
  if (isSuperAdmin(user)) return base;
  const roles = rolesFor(user);
  if (roles.has('admin')) return { ...base, $or: [
    { ownerAdminId: user.id }, ...(user.tenantId ? [{ tenantId: user.tenantId }] : []),
  ] };
  if (roles.has('trainer')) return { ...base, $or: [
    { trainerId: user.id }, ...(roles.has('student') ? [{ userId: user.id, trainerId: { $in: [null, ''] } }] : []),
  ] };
  return { ...base, userId: roles.has('student') ? user.id : { $in: [] } };
}

export function canReadLegacyStudent(user, student) {
  if (!student || student.active === false || user?.identityV2) return false;
  const roles = rolesFor(user);
  return managesLegacyRecord(user, student) ||
    (roles.has('student') && user.id === student.userId) ||
    (roles.has('trainer') && user.id === student.trainerId);
}

export function canManageLegacyAccount(user, target) {
  if (!target || target.role === 'SUPER_ADMIN') return false;
  return managesLegacyRecord(user, target) ||
    (!user?.identityV2 && rolesFor(user).has('admin') && target.id === user.id);
}

export function legacyAccountFilter(user) {
  if (isSuperAdmin(user)) return {};
  if (user?.identityV2 || !rolesFor(user).has('admin')) return { id: { $in: [] } };
  return { role: { $ne: 'SUPER_ADMIN' }, $or: [
    { id: user.id }, { ownerAdminId: user.id }, ...(user.tenantId ? [{ tenantId: user.tenantId }] : []),
  ] };
}
