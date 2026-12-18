import { edu, areas, check, validateParameters } from './calc/ssu.js';

export function todayJakarta() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date());
}
function educationIndex(levels) {
  const mapping = { SD: 0, SMP: 0, SMA: 0, SMK: 0, D3: 1, D4: 2, S1: 2, S2: 3, S3: 4 };
  const values = levels?.map((level) => mapping[String(level).trim().toUpperCase()]);
  return values?.length && values.every(Number.isInteger) ? Math.max(...values) : null;
}
export function emptyParameters(date) {
  return {
    date,
    umk: areas.map(() => ''),
    bonus: edu.map(() => ''),
    bounds: [],
    factors: [],
    gap: '',
    width: '',
    step: '',
    interval: '',
    limit: '',
    unit: '',
    budget: '',
    growth: '',
    budgetGrowth: '',
  };
}

export function fromWorkspace(data, date) {
  check(
    data?.branches?.length,
    'Akun belum memiliki mandat untuk melihat pegawai di cabang mana pun.'
  );
  const branches = new Map(data.branches.map((b) => [b.id, b]));
  const jobs = data.jobs.map((j) => ({
    id: j.id,
    n: j.name,
    branch: branches.get(j.branch_id ?? j.branchId)?.cabang,
    l: [],
  }));
  const byJob = new Map(jobs.map((j, i) => [j.id, i]));
  const people = new Map();
  for (const row of data.employees) {
    const branch = branches.get(row.branch_id);
    if (!branch || !row.id) continue;
    const person = people.get(row.id) ?? {
      employeeId: row.id,
      name: row.name,
      j: byJob.get(row.jabatan_id) ?? null,
      branches: new Map(),
      start: null,
      e: null,
      decisions: [],
      a: null,
      regionRevision: 0,
      canMapRegion: false,
    };
    person.branches.set(branch.id, branch);
    if (branch.can_read && row.region_revision != null) {
      person.a = areas.indexOf(row.region) >= 0 ? areas.indexOf(row.region) : null;
      person.regionRevision = row.region_revision;
      person.canMapRegion = row.can_map_region === true;
    }
    if (branch.can_read || branch.can_draft) {
      person.start = row.start_date ?? person.start;
      person.e = educationIndex(row.education) ?? person.e;
    }
    people.set(row.id, person);
  }
  for (const decision of data.decisions) {
    const person = people.get(decision.pegawai_id);
    if (!person?.branches.get(decision.cabang_id)?.can_read) continue;
    const amount = Number(decision.official_salary);
    if (
      decision.official_salary == null ||
      decision.official_salary === '' ||
      !Number.isFinite(amount) ||
      amount < 0 ||
      (amount === 0 && decision.component !== 'fixed_allowance')
    )
      continue;
    person.decisions.push({
      component: decision.component ?? 'base_salary',
      amount,
      from: decision.effective_from,
      to: decision.effective_to,
    });
  }
  const staff = [...people.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'id'))
    .map((person, i) => {
      const locations = [...person.branches.values()];
      const names = locations.map((b) => b.cabang).sort();
      return {
        ...person,
        id: String(i + 1),
        branches: names,
        salaryBranches: locations
          .filter((b) => b.can_read && b.can_draft)
          .map((b) => ({ id: b.id, name: b.cabang })),
        canRead: locations.some((b) => b.can_read),
      };
    });
  return {
    ...emptyParameters(date),
    jobs,
    staff,
    source: {
      legacy: !!data.legacy,
      regions: data.regions === true,
      branches: data.branches.map((b) => b.cabang),
      historyBranches: data.branches
        .filter((b) => b.can_read)
        .map((b) => ({ id: b.id, name: b.cabang })),
      canRead: data.branches.some((b) => b.can_read),
    },
  };
}

// Instalasi sebelum RPC 23 masih dapat membaca master dan penetapan melalui RPC bermandat.
async function legacyWorkspace(rpc, date) {
  const grants = await rpc('hris_get_access');
  const has = (permission, id) =>
    grants.some((g) => g.permission === permission && (!g.cabang_id || g.cabang_id === id));
  const staffing = grants.some((g) => g.permission.startsWith('manpower.'))
    ? await rpc('hris_staffing_workspace', {
        p_year: Number(date.slice(0, 4)) - Number(date.slice(5, 7) < '07'),
      })
    : { jobs: [], branches: [], employees: [] };
  const wage = grants.some((g) => g.permission.startsWith('wage.'))
    ? await rpc('hris_get_wage_branches')
    : [];
  const branches = new Map(staffing.branches.map((b) => [b.id, { id: b.id, cabang: b.cabang }]));
  const employees = [...staffing.employees],
    decisions = [];
  for (const { cabang_id: id, nama_cabang: cabang } of wage) {
    const args = { p_cabang_id: id };
    const can_read = has('wage.nominal.read', id),
      can_draft = has('wage.draft', id);
    if (!can_draft && !branches.has(id))
      throw new Error('Daftar pegawai untuk mandat ini memerlukan RPC HRIS 23.');
    branches.set(id, { id, cabang, can_read, can_draft });
    if (can_draft) {
      const rows = await rpc('hris_get_wage_employees', args);
      employees.push(
        ...rows.map((x) => ({
          id: x.pegawai_id,
          name: x.nama_lengkap,
          branch_id: id,
          jabatan_id: x.jabatan_id,
          start_date: x.tanggal_awal_masuk,
        }))
      );
    }
    if (can_read) {
      const history = await rpc('hris_get_wage_history', args);
      decisions.push(...history.map((x) => ({ ...x, cabang_id: id })));
    }
  }
  return {
    branches: [...branches.values()],
    employees,
    jobs: staffing.jobs,
    decisions,
    legacy: true,
  };
}
export async function loadSsu(rpc, date = todayJakarta()) {
  let data;
  try {
    data = await rpc('hris_ssu_workspace');
  } catch (error) {
    if (error.cause?.code !== 'PGRST202') throw error;
    data = await legacyWorkspace(rpc, date);
  }
  return fromWorkspace(data, date);
}

// Cadangan hanya memuat asumsi. Identitas, nominal dan daftar pegawai selalu berasal dari server.
export function parameterBackup(d) {
  const {
    date,
    umk,
    gap,
    width,
    step,
    interval,
    limit,
    unit,
    bonus,
    bounds,
    budget,
    growth,
    budgetGrowth,
    factors,
    minBaseShare,
  } = d;
  return {
    date,
    umk,
    gap,
    width,
    step,
    interval,
    limit,
    unit,
    bonus,
    bounds,
    budget,
    growth,
    budgetGrowth,
    factors,
    ...(minBaseShare == null ? {} : { minBaseShare }),
  };
}
export function applyBackup(current, data) {
  check(
    data?.version === 2 && data.parameters,
    'Gunakan cadangan parameter SSU versi 2. Data pegawai dari file tidak dapat dimuat.'
  );
  const params = parameterBackup(data.parameters);
  const jobs = current.jobs.map((j) => ({
    ...j,
    l: Array.isArray(params.factors) ? params.factors.map(() => null) : [],
  }));
  const next = { ...current, ...params, jobs };
  if (params.minBaseShare == null) delete next.minBaseShare;
  return validateParameters(next);
}
