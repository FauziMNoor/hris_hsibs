/**
 * Helper murni matriks Pengaturan Mandat:
 * - menggabungkan pegawai HIBRO dengan akun yang sudah memiliki mandat;
 * - menentukan mandat pada satu sel (akun × izin × cakupan cabang);
 * - menampung perubahan centang dan menyusunnya untuk RPC bulk.
 */

export const ALL_BRANCHES = 'all';

export function isInstitutional(permission) {
  return (
    permission === 'wage.decide' || permission === 'policy.read' || permission === 'policy.manage'
  );
}

export function effectiveBranchId(permission, scope) {
  if (isInstitutional(permission)) return null;
  return scope === ALL_BRANCHES ? null : scope;
}

export function cellKey(userId, permission, branchId) {
  return `${userId}|${permission}|${branchId ?? ALL_BRANCHES}`;
}

export function findGrant(grants, userId, permission, branchId) {
  return (
    (grants ?? []).find(
      (grant) =>
        grant.userId === userId &&
        grant.permission === permission &&
        (grant.branchId ?? null) === (branchId ?? null)
    ) ?? null
  );
}

export function matrixRows(employees, grants) {
  const byUser = new Map();

  for (const employee of employees ?? []) {
    if (!employee?.userId) continue;
    if (!byUser.has(employee.userId)) {
      byUser.set(employee.userId, {
        userId: employee.userId,
        employeeId: employee.id ?? null,
        name: employee.name || employee.email || employee.userId,
        email: employee.email || '',
        branchId: employee.branchId ?? null,
      });
    }
  }

  for (const grant of grants ?? []) {
    if (!grant?.userId || byUser.has(grant.userId)) continue;
    byUser.set(grant.userId, {
      userId: grant.userId,
      employeeId: null,
      name: grant.email || grant.userId,
      email: grant.email || '',
      branchId: null,
    });
  }

  return [...byUser.values()].sort(
    (a, b) =>
      (a.name || '').localeCompare(b.name || '', 'id') ||
      (a.email || '').localeCompare(b.email || '', 'id') ||
      a.userId.localeCompare(b.userId)
  );
}

export function groupGrantsByUser(grants) {
  const groups = new Map();
  for (const grant of grants ?? []) {
    if (!grant?.userId) continue;
    if (!groups.has(grant.userId)) {
      groups.set(grant.userId, {
        userId: grant.userId,
        email: grant.email || grant.userId,
        grants: [],
      });
    }
    groups.get(grant.userId).grants.push(grant);
  }
  return [...groups.values()].sort(
    (a, b) => (a.email || '').localeCompare(b.email || '', 'id') || a.userId.localeCompare(b.userId)
  );
}

export function cellInfo({ grants, row, permission, scope }) {
  const branchId = effectiveBranchId(permission, scope);
  const grant = findGrant(grants, row.userId, permission, branchId);

  return {
    key: cellKey(row.userId, permission, branchId),
    userId: row.userId,
    permission,
    branchId,
    grant,
    existing: Boolean(grant),
    active: grant ? Boolean(grant.active) : false,
    canGrant: Boolean(row.employeeId),
    canToggle: Boolean(grant) || Boolean(row.employeeId),
  };
}

export function isChecked(cell, pending) {
  const entry = pending?.[cell.key];
  return entry ? entry.checked : cell.existing;
}

export function toggleCell(pending, cell) {
  const desired = !isChecked(cell, pending);
  const next = { ...(pending ?? {}) };

  if (desired === cell.existing) {
    delete next[cell.key];
  } else {
    next[cell.key] = {
      userId: cell.userId,
      permission: cell.permission,
      branchId: cell.branchId ?? null,
      checked: desired,
    };
  }

  return next;
}

export function buildBulkChanges({ rows, grants, pending }) {
  const rowById = new Map((rows ?? []).map((row) => [row.userId, row]));
  const changes = [];

  for (const entry of Object.values(pending ?? {})) {
    const grant = findGrant(grants, entry.userId, entry.permission, entry.branchId);
    if (entry.checked) {
      if (grant) continue;
      const row = rowById.get(entry.userId);
      if (!row?.employeeId) continue;
      changes.push({
        action: 'grant',
        employeeId: row.employeeId,
        userId: entry.userId,
        permission: entry.permission,
        branchId: entry.branchId ?? null,
      });
    } else if (grant) {
      changes.push({ action: 'revoke', id: grant.id });
    }
  }

  return changes;
}
