/**
 * Helper murni matriks Pengaturan Mandat:
 * - menggabungkan pegawai HIBRO dengan akun yang sudah memiliki mandat;
 * - menentukan mandat pada satu sel (akun × izin × cakupan cabang);
 * - menampung perubahan centang dan menyusunnya untuk RPC bulk.
 */

export const ALL_BRANCHES = 'all';
export const PERSONAL_OVERTIME_THR = ['wage.personal_overtime', 'wage.personal_thr'];
export const PERSONAL_PAYROLL = [
  ...PERSONAL_OVERTIME_THR,
  'wage.personal_fixed',
  'wage.personal_variable',
  'wage.personal_honor',
  'wage.personal_bonus',
  'wage.personal_adjustment',
  'wage.personal_health',
  'wage.personal_employment',
  'wage.personal_tax_profile',
  'wage.personal_pph21',
  'wage.personal_deduction',
  'wage.personal_refund',
  'wage.personal_benefit',
  'wage.personal_period',
  'wage.personal_thp',
];
export const PERSONAL_SALARY = 'wage.personal_approve';
export const SELF_APPROVE = 'policy.self_approve';
const policyRequirements = ['policy.manage', 'policy.decide'];

export function isInstitutional(permission) {
  return [
    'wage.decide',
    'policy.read',
    ...policyRequirements,
    SELF_APPROVE,
    PERSONAL_SALARY,
    ...PERSONAL_PAYROLL,
  ].includes(permission);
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

export function exceptionBlocker({ grants, row, pending }) {
  const holder = grants.find((g) => g.permission === SELF_APPROVE);
  if (holder && holder.userId !== row.userId)
    return 'Cabut pengecualian pada akun Direktur sebelumnya terlebih dahulu.';
  if (!row.employeeId) return 'Pilih pegawai aktif dengan akun HIBRO yang terhubung.';
  const ready = policyRequirements.every((permission) => {
    const cell = cellInfo({ grants, row, permission });
    return isChecked(cell, pending) && (!cell.existing || cell.active);
  });
  return ready
    ? ''
    : 'Centang Kelola Struktur & Skala Upah dan Pengesahan kebijakan SSU Direktur terlebih dahulu.';
}

export function personalSalaryBlocker({ grants, row, pending }) {
  const blocked = exceptionBlocker({ grants, row, pending });
  if (blocked) return blocked;
  const ready = [SELF_APPROVE, 'wage.decide'].every((permission) => {
    const cell = cellInfo({ grants, row, permission });
    return isChecked(cell, pending) && (!cell.existing || cell.active);
  });
  return ready ? '' : 'Centang Pengecualian Direktur dan penetapan gaji terlebih dahulu.';
}

export function toggleAccess(pending, cell, grants) {
  let next = toggleCell(pending, cell);
  if (policyRequirements.includes(cell.permission) && !isChecked(cell, next)) {
    const special = cellInfo({ grants, row: { userId: cell.userId }, permission: SELF_APPROVE });
    if (isChecked(special, next)) next = toggleCell(next, special);
  }
  if (
    [...policyRequirements, SELF_APPROVE, 'wage.decide'].includes(cell.permission) &&
    !isChecked(cell, next)
  ) {
    for (const permission of [PERSONAL_SALARY, ...PERSONAL_PAYROLL]) {
      const personal = cellInfo({
        grants,
        row: { userId: cell.userId },
        permission,
      });
      if (isChecked(personal, next)) next = toggleCell(next, personal);
    }
  }
  return next;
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

export function accessSaveRequest({ rows, grants, pending }) {
  const entries = Object.values(pending);
  const payroll = entries.find((entry) => PERSONAL_PAYROLL.includes(entry.permission));
  if (payroll) {
    const row = rows.find((r) => r.userId === payroll.userId);
    const rest = { ...pending };
    const changes = [];
    for (const [key, entry] of Object.entries(pending)) {
      if (!row || entry.userId !== row.userId) throw new Error('Periksa kembali akun terpilih.');
      if (![PERSONAL_SALARY, ...PERSONAL_PAYROLL].includes(entry.permission)) continue;
      const existing = findGrant(grants, row.userId, entry.permission, null);
      if (entry.checked ? !row.employeeId || existing : !existing)
        throw new Error('Data akun atau mandat sudah berubah. Muat ulang Pengaturan Mandat.');
      changes.push({
        action: entry.checked ? 'grant' : 'revoke',
        permission: entry.permission,
        id: existing?.id,
      });
      delete rest[key];
    }
    const { rpc, args } = directorAccessRequest({ rows, grants, pending: rest });
    return {
      rpc: 'hris_save_personal_payroll_access',
      args: {
        p_user_id: row.userId,
        p_employee_id: row.employeeId ?? null,
        p_personal: changes,
        p_add_director: rpc === 'hris_save_ssu_director_access' && !args.p_revoke_id,
        p_director_revoke_id: args.p_revoke_id ?? null,
        p_changes: args.p_changes,
      },
    };
  }
  const personal = Object.values(pending).find((entry) => entry.permission === PERSONAL_SALARY);
  if (personal) {
    const row = rows.find((r) => r.userId === personal.userId);
    const existing = findGrant(grants, personal.userId, PERSONAL_SALARY, null);
    if (
      !row ||
      (personal.checked ? !row.employeeId || existing : !existing) ||
      Object.values(pending).some((entry) => entry.userId !== personal.userId)
    )
      throw new Error('Data akun atau mandat sudah berubah. Muat ulang Pengaturan Mandat.');
    const rest = { ...pending };
    delete rest[cellKey(row.userId, PERSONAL_SALARY, null)];
    const { rpc, args } = directorAccessRequest({ rows, grants, pending: rest });
    return {
      rpc: 'hris_save_personal_salary_access',
      args: {
        p_user_id: row.userId,
        p_employee_id: row.employeeId ?? null,
        p_revoke_id: existing?.id ?? null,
        p_add_director: rpc === 'hris_save_ssu_director_access' && !args.p_revoke_id,
        p_director_revoke_id: args.p_revoke_id ?? null,
        p_changes: args.p_changes,
      },
    };
  }
  return directorAccessRequest({ rows, grants, pending });
}

function directorAccessRequest({ rows, grants, pending }) {
  const special = Object.values(pending).find((entry) => entry.permission === SELF_APPROVE);
  const changes = buildBulkChanges({ rows, grants, pending });
  if (!special) return { rpc: 'hris_save_staffing_access_bulk', args: { p_changes: changes } };

  const row = rows.find((r) => r.userId === special.userId);
  const existing = findGrant(grants, special.userId, SELF_APPROVE, null);
  if (!row || (special.checked ? !row.employeeId || existing : !existing))
    throw new Error('Data akun atau mandat sudah berubah. Muat ulang Pengaturan Mandat.');
  return {
    rpc: 'hris_save_ssu_director_access',
    args: {
      p_user_id: row.userId,
      p_employee_id: row.employeeId,
      p_revoke_id: existing?.id ?? null,
      p_changes: changes.filter((c) =>
        c.action === 'grant' ? c.permission !== SELF_APPROVE : c.id !== existing?.id
      ),
    },
  };
}
