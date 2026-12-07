import test from 'node:test';
import assert from 'node:assert/strict';

import { EXAMPLE_MANPOWER_POLICY } from '../../src/lib/hris/calc/policy-examples.js';
import {
  buildRowsCsv,
  academicMonthLabel,
  computeRoleRow,
  monthlySeries,
  projectedAdditions,
  roleMonthlyNeed,
  summarizeRows,
} from '../../src/lib/hris/staffing-scenario.js';

const plan = {
  id: 'plan',
  roleKey: 'guru',
  status: 'approved',
  tambahan: 1,
  effectiveMonth: 2,
  schedule: { startMonth: 2, endMonth: 8, interval: 3 },
};
const candidate = {
  planId: 'plan',
  roleKey: 'guru',
  stage: 'accepted',
  startMonth: 5,
  workType: 'FT',
  monthlyHours: 60,
};

test('proyeksi membutuhkan persetujuan, tahap diterima, tanggal mulai, dan jadwal yang cocok', () => {
  assert.equal(projectedAdditions('guru', 2, [plan], [candidate]).total, 0);
  assert.equal(projectedAdditions('guru', 6, [plan], [candidate]).total, 0);
  assert.equal(projectedAdditions('guru', 5, [plan], [candidate, candidate]).total, 1);
  assert.equal(
    projectedAdditions('guru', 5, [plan], [{ ...candidate, stage: 'interview' }]).total,
    0
  );
  assert.equal(
    projectedAdditions('guru', 5, [{ ...plan, status: 'reviewed' }], [candidate]).total,
    0
  );
  assert.equal(
    projectedAdditions('guru', 5, [plan], [{ ...candidate, employeeId: 'hibro' }]).total,
    0
  );
  assert.equal(projectedAdditions('guru', 5, [plan], []).total, 0);
});

test('Tahun Ajaran 2026/2027: jadwal dan kandidat dapat melintasi Desember–Januari', () => {
  const academicPlan = {
    ...plan,
    effectiveMonth: 12,
    schedule: { startMonth: 12, endMonth: 6, interval: 2, academic: true },
  };
  const newHire = { ...candidate, startMonth: 1 };
  assert.equal(academicMonthLabel(2026, 7), 'Jul 2026');
  assert.equal(academicMonthLabel(2026, 1), 'Jan 2027');
  assert.equal(projectedAdditions('guru', 12, [academicPlan], [newHire]).total, 0);
  assert.equal(projectedAdditions('guru', 1, [academicPlan], [newHire]).total, 0);
  assert.equal(projectedAdditions('guru', 2, [academicPlan], [newHire]).total, 1);
  assert.equal(projectedAdditions('guru', 7, [academicPlan], [newHire]).total, 0);
});

const guru = {
  key: 'guru',
  branchId: 'campus',
  jobId: 'job',
  method: 'workload',
  activities: [
    {
      name: 'Mengajar',
      hoursPerCycle: 2,
      frequencyPerMonth: 90,
      level: 'Senior/Specialist',
      startMonth: 2,
      endMonth: 8,
      interval: 3,
      workType: 'FT',
    },
  ],
};

test('aktivitas Tahun Ajaran aktif hanya pada bulan yang termasuk jadwal lintas tahun', () => {
  const role = {
    ...guru,
    activities: [{ ...guru.activities[0], startMonth: 11, endMonth: 1, interval: 1, academic: true }],
  };
  const context = { policy: EXAMPLE_MANPOWER_POLICY };
  assert.equal(computeRoleRow(role, 12, context).needHours, 180);
  assert.equal(computeRoleRow(role, 1, context).needHours, 180);
  assert.equal(computeRoleRow(role, 2, context).needHours, 0);
});

test('kebutuhan 180 jam, alokasi 120 jam dan kandidat cocok 60 jam', () => {
  const allocations = ['01', '02', '03', '04', '05', '06'].map((day) => ({
    cabang_id: 'campus',
    jabatan_id: 'job',
    work_date: `2027-05-${day}`,
    employee_id: 'employee',
    work_type: 'FT',
    allocated_hours: 20,
  }));
  const context = {
    policy: EXAMPLE_MANPOWER_POLICY,
    hibro: { loaded: true, allocations },
    plans: [plan],
    candidates: [candidate],
  };
  const row = computeRoleRow(guru, 5, context);
  assert.equal(row.needHours, 180);
  assert.equal(row.gapsHours, 60);
  assert.equal(row.projectedGapsHours, 0);
  assert.equal(row.available, 1);
  assert.equal(
    computeRoleRow(guru, 5, { ...context, candidates: [{ ...candidate, workType: 'PT' }] })
      .projectedGapsHours,
    60
  );
  assert.deepEqual(monthlySeries([row]).available.slice(3, 6), [null, 1, null]);
});

test('input batal atau kapasitas hilang tidak berubah menjadi kebutuhan nol', () => {
  const incomplete = roleMonthlyNeed(guru, {
    policy: { productivityFactors: { 'Senior/Specialist': 1 } },
  });
  assert.equal(incomplete.months[4], null);
  const zero = roleMonthlyNeed(
    {
      ...guru,
      activities: [{ ...guru.activities[0], hoursPerCycle: 0 }],
    },
    { policy: { productivityFactors: { 'Senior/Specialist': 1 } } }
  );
  assert.equal(zero.months[4], 0);
  assert.equal(roleMonthlyNeed({ method: 'structural', formation: null }).months[4], null);
});

test('metode yang belum diisi dibedakan dari cakupan yang belum diketahui', () => {
  const context = { policy: EXAMPLE_MANPOWER_POLICY, hibro: { loaded: true, allocations: [] } };
  const unset = computeRoleRow({ ...guru, method: undefined }, 5, context);
  assert.equal(unset.need, null);
  assert.equal(unset.basisLabel, 'Belum ditetapkan');
  assert.deepEqual(
    unset.reasons.map((reason) => reason.code),
    ['METODE_BELUM_DITETAPKAN']
  );

  const structural = computeRoleRow({ ...guru, method: 'structural', formation: 1 }, 5, context);
  assert.equal(structural.need, 1);
  assert.equal(structural.gap, null);
  assert.match(structural.reasons[0].message, /Tanggal layanan/);

  const workload = computeRoleRow(guru, 5, context);
  assert.equal(workload.needHours, 180);
  assert.equal(workload.gapsHours, null);
  assert.match(workload.reasons[0].message, /alokasi jam/);
});

test('snapshot HIBRO tidak disalin ke bulan lain dan populasi tidak digandakan antarlayanan', () => {
  const context = {
    hibro: { loaded: true, allocations: [] },
    studentSnapshot: { month: 5, rows: [{ branch_id: 'campus', total: 70, ikhwan: 70 }] },
  };
  const role = { ...guru, method: 'ratio', genderGroup: 'ikhwan', studentsPerStaff: 14 };
  const row = computeRoleRow(role, 5, context);
  assert.equal(row.need, 5);
  assert.equal(row.needByMonth[3], null);
  assert.equal(summarizeRows([row, { ...row, key: 'another-role' }]).students, 70);
  assert.equal(summarizeRows([row]).gap, null);
});

test('formasi dua tanggal tidak tertutup oleh satu penugasan penuh dan satu penugasan parsial', () => {
  const role = {
    ...guru,
    year: 2027,
    method: 'structural',
    formation: 1,
    coverageDaysByMonth: { 5: '4,5' },
  };
  const base = {
    cabang_id: 'campus',
    jabatan_id: 'job',
    employee_id: 'employee',
    capacity_hours: 8,
  };
  const allocations = [
    { ...base, work_date: '2027-05-04', allocated_hours: 8 },
    { ...base, work_date: '2027-05-05', allocated_hours: 4 },
  ];
  const row = computeRoleRow(role, 5, { hibro: { loaded: true, allocations } });
  assert.equal(row.available, 1);
  assert.equal(row.uncoveredDays, 1);
  assert.equal(row.gap, 1);
});

test('laporan mempertahankan data kosong dan menetralkan teks formula spreadsheet', () => {
  const row = computeRoleRow({ ...guru, role: '=RUMUS()', method: 'structural' }, 5);
  const csv = buildRowsCsv([row], { job: 'Guru', year: 2027 });
  assert.ok(csv.includes(`"'=RUMUS()"`));
  assert.ok(csv.includes('"Jabatan";"Guru"'));
  assert.ok(csv.includes('"staffing-v1"'));
});
