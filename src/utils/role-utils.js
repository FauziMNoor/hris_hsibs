/**
 * Helper multi-role (port dari HIBRO).
 * User dapat memiliki lebih dari satu role (rangkap jabatan):
 * - user.role  = role utama (primary, dari users_hibro.role)
 * - user.roles = semua role user (utama + tambahan, dari get_user_role_keys)
 *
 * Catatan HRIS: role HIBRO hanya dipakai sebagai konteks tampilan
 * (mis. menyaring menu sidebar). Sumber izin yang sah di HRIS tetap
 * mandat berbasis auth.uid() yang diverifikasi di RPC (fail-closed),
 * bukan role HIBRO.
 */

/**
 * Ambil semua role user sebagai array (selalu mengandung role utama).
 * @param {object|null} user - user dari useMockedUser()
 * @returns {string[]}
 */
export function getUserRoles(user) {
  if (!user) return [];

  const extra = Array.isArray(user.roles) ? user.roles.filter(Boolean) : [];
  const primary = user.role || null;

  const roles = [...extra];
  if (primary && !roles.includes(primary)) roles.unshift(primary);

  return roles;
}

/**
 * Cek apakah user memiliki role tertentu (utama ataupun tambahan).
 * @param {object|null} user
 * @param {string} roleKey
 * @returns {boolean}
 */
export function hasRole(user, roleKey) {
  if (!roleKey) return false;
  return getUserRoles(user).includes(roleKey);
}

/**
 * Cek apakah user memiliki SALAH SATU dari daftar role.
 * Mirip allowedRoles.includes(user.role) versi multi-role.
 * @param {object|null} user
 * @param {string[]|null|undefined} allowedRoles
 * @returns {boolean}
 */
export function hasAnyRole(user, allowedRoles) {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  const roles = getUserRoles(user);
  return roles.some((r) => allowedRoles.includes(r));
}
