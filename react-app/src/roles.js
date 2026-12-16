/**
 * School workspace roles returned by the API.
 * Keep the UI aligned with the backend's school_admin role name.
 */
export function isSchoolAdmin(user) {
  const role = String(user?.role || '').trim().toLowerCase().replace(/[ -]+/g, '_');
  return ['admin', 'school_admin', 'administrator'].includes(role);
}
