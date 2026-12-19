import test from 'node:test';
import assert from 'node:assert/strict';

import { EXAMPLE_MANPOWER_POLICY } from '../../src/lib/hris/calc/policy-examples.js';
import {
  ALL_BRANCHES_CAMPUS,
  buildRowsCsv,
  academicMonthLabel,
  campusNeedMatrix,
  computeProposalRow,
  computeRoleRow,
  jobGroupTotals,
  monthlySeries,
  projectedAdditions,
  proposalAppliesInMonth,
  proposalFirstMonthLabel,
  roleBranchId,
  roleJobId,
  roleMonthlyNeed,
  scopedRoleForKey,
  shortageLabel,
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

test('usulan baru mulai dihitung pada bulan yang dipilih dan berhenti setelah bulan akhir', () => {
  const proposal = {
    effectiveMonth: 12,
    schedule: { startMonth: 12, endMonth: 2, interval: 1, academic: true },
  };
  assert.equal(proposalFirstMonthLabel(2026, proposal), 'Des 2026');
  assert.deepEqual(
    [11, 12, 1, 2, 3].filter((month) => proposalAppliesInMonth(proposal, month)),
    [12, 1, 2]
  );
  const legacy = {
    effectiveMonth: 8,
    schedule: { startMonth: 7, endMonth: 6, interval: 2, academic: true },
  };
  assert.equal(proposalFirstMonthLabel(2026, legacy), 'Sep 2026');
});

test('usulan rasio memakai populasi yang direkam, tanpa mengisi bulan yang dulu kosong', () => {
  const role = {
    key: 'job',
    year: 2026,
    branchId: 'branch',
    jobId: 'job',
    method: 'ratio',
    studentsPerStaff: 20,
    populationByMonth: { 8: 200 },
  };
  const proposal = {
    method: 'ratio',
    parameters: {
      studentsPerStaff: 10,
      proposalPopulationByMonth: { 8: 100, 9: null, 10: 0 },
    },
  };
  const context = {
    hibro: { loaded: true, allocations: [] },
    studentSnapshot: { month: 9, rows: [{ branch_id: 'branch', total: 200 }] },
  };
  assert.equal(computeProposalRow(role, proposal, 8, context).need, 10);
  assert.equal(computeProposalRow(role, proposal, 9, context).need, null);
  assert.equal(computeProposalRow(role, proposal, 10, context).need, 0);
  assert.equal(computeProposalRow(role, { method: 'ratio', parameters: {} }, 8, context).need, null);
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

test('Kalender guru memperbarui kapasitas tanpa mengubah frekuensi, manual atau snapshot usulan', () => {
  const days = Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,20]));
  const calendar = {year:2027,yearId:'ta',scopes:[{branch:'campus',scope:'class:11',days}]};
  const context = {policy:EXAMPLE_MANPOWER_POLICY,hibro:{loaded:true,calendar}};
  const role = {...guru,year:2027,daysByMonth:{2:5},policy:{teacherCalendar:{scope:'class:11'}}};
  const before = computeRoleRow(role,2,context);
  assert.equal(before.needHours,180);
  assert.equal(before.need,2);
  assert.equal(before.parameters.daysByMonth[2],5);
  const snapshot = {method:'workload',parameters:before.parameters};
  calendar.scopes[0].days={...days,2:10,5:0};
  const changed=computeRoleRow(role,2,context);
  assert.equal(changed.need,3);
  assert.equal(changed.needHours,180);
  assert.equal(computeRoleRow(role,5,context).need,null);
  assert.equal(computeProposalRow(role,snapshot,2,context).need,2);
  assert.equal(computeRoleRow({...role,policy:{}},2,context).need,6);
  assert.equal(computeRoleRow({...role,branchId:'other'},2,context).need,null);
  assert.equal(computeRoleRow(role,2,{...context,hibro:{loaded:true}}).need,null);
});

test('aktivitas Tahun Ajaran aktif hanya pada bulan yang termasuk jadwal lintas tahun', () => {
  const role = {
    ...guru,
    activities: [
      { ...guru.activities[0], startMonth: 11, endMonth: 1, interval: 1, academic: true },
    ],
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

test('basis ketersediaan bulanan: selisih dari pegawai unik teralokasi', () => {
  const role = {
    ...guru,
    year: 2027,
    method: 'structural',
    formation: 1,
    coverageBasis: 'monthly',
  };
  const base = {
    cabang_id: 'campus',
    jabatan_id: 'job',
    capacity_hours: 8,
    work_type: 'FT',
  };
  const allocations = [
    { ...base, employee_id: 'employee', work_date: '2027-05-04', allocated_hours: 4 },
    { ...base, employee_id: 'employee', work_date: '2027-05-05', allocated_hours: 4 },
    { ...base, employee_id: 'employee2', work_date: '2027-05-05', allocated_hours: 6 },
  ];
  const context = { hibro: { loaded: true, allocations } };
  const row = computeRoleRow(role, 5, context);
  assert.equal(row.available, 2);
  assert.equal(row.allocatedHours, 14);
  assert.equal(row.gap, 0);
  assert.equal(row.status, 'ok');
  assert.equal(row.uncoveredDays, null);

  const empty = computeRoleRow(role, 5, { hibro: { loaded: true, allocations: [] } });
  assert.equal(empty.gap, null);
  assert.equal(empty.status, 'incomplete');
  assert.match(empty.reasons[0].message, /alokasi pegawai/);

  const ratio = computeRoleRow(
    { ...role, method: 'ratio', studentsPerStaff: 10, populationByMonth: { 5: 25 } },
    5,
    context
  );
  assert.equal(ratio.need, 3);
  assert.equal(ratio.gap, 1);
  assert.equal(summarizeRows([ratio]).gap, 1);
});

test('laporan mempertahankan data kosong dan menetralkan teks formula spreadsheet', () => {
  const row = computeRoleRow({ ...guru, role: '=RUMUS()', method: 'structural' }, 5);
  const csv = buildRowsCsv([row], { job: 'Guru', year: 2027 });
  assert.ok(csv.includes(`"'=RUMUS()"`));
  assert.ok(csv.includes('"Jabatan";"Guru"'));
  assert.ok(csv.includes('"staffing-v2"'));
});

test('total grup jabatan menjumlahkan cabang yang terhitung dan menandai yang belum', () => {
  const known = {
    key: 'a',
    campus: 'Purworejo',
    role: 'Musyrif',
    method: 'ratio',
    need: 5,
    available: 3,
    gap: 2,
  };
  const unknown = {
    key: 'b',
    campus: 'Bekasi',
    role: 'Musyrif',
    method: 'ratio',
    need: null,
    available: null,
    gap: null,
  };
  const totals = jobGroupTotals([known, unknown]);
  assert.deepEqual(totals.need, { total: 5, missing: 1 });
  assert.deepEqual(totals.available, { total: 3, missing: 1 });
  assert.deepEqual(totals.gap, { total: 2, missing: 1 });
  assert.deepEqual(totals.gapHours, { total: null, missing: 0 });
});

test('total grup menghitung pegawai unik antarcabang saat alokasi HIBRO tersedia', () => {
  const rows = [
    {
      key: 'a',
      campus: 'Purworejo',
      role: 'Musyrif',
      method: 'workload',
      need: 2,
      availableByMonth: [[]],
      assignments: [{ employee_id: 'e1' }, { employee_id: 'e2' }],
      available: 2,
      gap: null,
      gapsHours: 4,
    },
    {
      key: 'b',
      campus: 'Bekasi',
      role: 'Musyrif',
      method: 'workload',
      need: 3,
      availableByMonth: [[]],
      assignments: [{ employee_id: 'e2' }, { employee_id: 'e3' }],
      available: 2,
      gap: null,
      gapsHours: 6,
    },
  ];
  const totals = jobGroupTotals(rows);
  assert.deepEqual(totals.need, { total: 5, missing: 0 });
  assert.deepEqual(totals.available, { total: 3, missing: 0 });
  assert.deepEqual(totals.gap, { total: null, missing: 0 });
  assert.deepEqual(totals.gapHours, { total: 10, missing: 0 });
});

test('label kekurangan tidak mencampur satuan orang dan jam', () => {
  assert.equal(shortageLabel({ gap: 3, gapHours: null }), '3 orang');
  assert.equal(shortageLabel({ gap: null, gapHours: 2.5 }), '2,5 jam');
  assert.equal(shortageLabel({ gap: 3, gapHours: 2.5 }), '3 orang · 2,5 jam');
  assert.equal(shortageLabel({ gap: 3, gapHours: null }, { peopleUnit: '' }), '3');
  assert.equal(shortageLabel({}), null);
  assert.equal(shortageLabel({ gap: 0, gapHours: 0 }), '0 orang · 0 jam');
});

test('ringkasan menjumlahkan baris terhitung dan memisahkan kekurangan orang/jam', () => {
  const rows = [
    {
      key: 'a',
      campus: 'Purworejo',
      method: 'ratio',
      need: 5,
      availableByMonth: [[]],
      assignments: [],
      available: null,
      gap: 2,
      projectedGap: null,
      gapsHours: null,
      students: 70,
      genderGroup: '',
      status: 'gap',
    },
    {
      key: 'b',
      campus: 'Bekasi',
      method: 'workload',
      need: 3,
      availableByMonth: [[]],
      assignments: [{ employee_id: 'e1' }],
      available: 1,
      gap: null,
      projectedGap: null,
      gapsHours: 4,
      projectedGapsHours: 1,
      status: 'gap',
    },
    {
      key: 'c',
      campus: 'Sukabumi',
      method: 'ratio',
      need: null,
      availableByMonth: [[]],
      assignments: [],
      available: null,
      gap: null,
      projectedGap: null,
      gapsHours: null,
      students: null,
      genderGroup: '',
      status: 'incomplete',
    },
  ];
  const summary = summarizeRows(rows);
  assert.equal(summary.need, 8);
  assert.equal(summary.needMissing, 1);
  assert.equal(summary.available, 1);
  assert.equal(summary.availableMissing, 2);
  assert.equal(summary.gap, 2);
  assert.equal(summary.gapMissing, 1);
  assert.equal(summary.gapHours, 4);
  assert.equal(summary.gapHoursMissing, 0);
  assert.equal(summary.projectedGapHours, 1);
  assert.equal(summary.incomplete, 1);
  assert.equal(summary.students, 70);
  assert.equal(summary.studentsMissing, 1);
  assert.equal(shortageLabel(summary), '2 orang · 4 jam');
});

test('baris lembaga menjumlahkan santri seluruh cabang untuk kebutuhan rasio', () => {
  const context = {
    hibro: { loaded: true, allocations: [] },
    studentSnapshot: {
      month: 5,
      rows: [
        { branch_id: 'a', total: 70, ikhwan: 40, akhwat: 30 },
        { branch_id: 'b', total: 50, ikhwan: 30, akhwat: 20 },
      ],
    },
  };
  const role = {
    key: 'null:job',
    branchId: null,
    jobId: 'job',
    method: 'ratio',
    studentsPerStaff: 40,
  };
  const row = computeRoleRow(role, 5, context);
  assert.equal(row.students, 120);
  assert.equal(row.need, 3);
  // Bulan tanpa snapshot tetap belum dapat dihitung, bukan nol.
  assert.equal(row.needByMonth[3], null);
});

test('baris lembaga mengagregasi alokasi lintas cabang dengan pegawai unik', () => {
  const role = {
    key: 'null:job',
    branchId: null,
    jobId: 'job',
    year: 2027,
    method: 'structural',
    formation: 1,
    coverageDaysByMonth: { 5: '4' },
  };
  const allocations = [
    {
      cabang_id: 'a',
      jabatan_id: 'job',
      employee_id: 'direktur',
      work_date: '2027-05-04',
      allocated_hours: 8,
      capacity_hours: 8,
    },
    {
      cabang_id: 'b',
      jabatan_id: 'job',
      employee_id: 'direktur',
      work_date: '2027-05-04',
      allocated_hours: 0.5,
      capacity_hours: 8.5,
    },
    {
      cabang_id: 'a',
      jabatan_id: 'job-lain',
      employee_id: 'orang-lain',
      work_date: '2027-05-04',
      allocated_hours: 8,
      capacity_hours: 8,
    },
  ];
  const row = computeRoleRow(role, 5, { hibro: { loaded: true, allocations } });
  assert.equal(row.available, 1);
  assert.equal(row.gap, 0);
  assert.equal(row.status, 'ok');
});

test('baris lembaga beban kerja menjumlahkan jam teralokasi lintas cabang', () => {
  const role = { ...guru, key: 'null:job', branchId: null };
  const allocations = [
    {
      cabang_id: 'a',
      jabatan_id: 'job',
      employee_id: 'e1',
      work_date: '2027-05-02',
      work_type: 'FT',
      allocated_hours: 60,
    },
    {
      cabang_id: 'b',
      jabatan_id: 'job',
      employee_id: 'e2',
      work_date: '2027-05-03',
      work_type: 'FT',
      allocated_hours: 60,
    },
  ];
  const context = { policy: EXAMPLE_MANPOWER_POLICY, hibro: { loaded: true, allocations } };
  const row = computeRoleRow(role, 5, context);
  assert.equal(row.needHours, 180);
  assert.equal(row.gapsHours, 60);
  assert.equal(row.available, 2);
});

test('baris cabang tidak menghitung alokasi cabang lain pada jabatan yang sama', () => {
  const role = { ...guru, method: 'structural', formation: 1, coverageDaysByMonth: { 5: '4' } };
  const allocations = [
    {
      cabang_id: 'other',
      jabatan_id: 'job',
      employee_id: 'direktur',
      work_date: '2027-05-04',
      allocated_hours: 8,
      capacity_hours: 8,
    },
  ];
  const row = computeRoleRow(role, 5, { hibro: { loaded: true, allocations } });
  assert.equal(row.available, null);
  assert.equal(row.gap, null);
  assert.equal(row.status, 'incomplete');
});

test('matriks kebutuhan per cabang: kolom Juli–Juni, belum terhitung tidak jadi nol', () => {
  // needByMonth diindeks bulan kalender: index 6 = Juli, index 0 = Januari.
  const rows = [
    {
      key: 'a',
      campus: 'Purworejo',
      role: 'Musyrif Ikhwan',
      needByMonth: [null, null, null, null, null, null, 3, 3, 4, 4, 4, 5],
    },
    {
      key: 'b',
      campus: 'Purworejo',
      role: 'Guru',
      needByMonth: [null, null, null, null, null, null, 2, 2, 2, 2, 2, 2],
    },
    {
      key: 'c',
      campus: 'Bekasi',
      role: 'Guru',
      needByMonth: new Array(12).fill(null),
    },
    {
      key: 'd',
      campus: 'Magelang',
      role: 'Direktur',
      needByMonth: [null, null, null, null, null, null, 1, 1, 1, 1, 1, 1],
    },
    {
      key: 'e',
      campus: ALL_BRANCHES_CAMPUS,
      campusNames: ['Purworejo'],
      role: 'Bendahara',
      needByMonth: [null, null, null, null, null, null, 1, 1, 1, 1, 1, 1],
      assignments: [
        { cabang_id: 'purworejo', serviceBranchIds: ['sukabumi'] },
        { cabang_id: 'purworejo', serviceBranchIds: ['sukabumi'] },
      ],
    },
    {
      key: 'f',
      campus: ALL_BRANCHES_CAMPUS,
      role: 'Sekretaris',
      needByMonth: [null, null, null, null, null, null, 1, 1, 1, 1, 1, 1],
    },
  ];
  const matrix = campusNeedMatrix(rows, ['Bekasi', 'Purworejo', 'Sukabumi']);
  assert.deepEqual(matrix.months, [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6]);
  // Urutan baris mengikuti daftar cabang; cabang tanpa baris tetap tampil.
  assert.deepEqual(
    matrix.rows.map((row) => row.campus),
    ['Bekasi', 'Purworejo', 'Sukabumi']
  );
  const purworejo = matrix.rows[1];
  assert.equal(purworejo.cells[0].total, 6); // Juli: 3 + 2 cabang + 1 Bendahara
  assert.equal(purworejo.cells[0].missing, 0);
  assert.equal(purworejo.cells[0].roles, 3);
  assert.equal(purworejo.cells[11].total, null); // Juni belum terhitung
  assert.equal(purworejo.cells[11].missing, 3);
  assert.deepEqual(
    purworejo.jobs.map((job) => job.role),
    ['Bendahara', 'Guru', 'Musyrif Ikhwan']
  );
  assert.equal(purworejo.jobs[0].cells[0].total, 1); // Bendahara Juli
  assert.equal(purworejo.jobs[0].cells[0].roles, 1);
  assert.deepEqual(purworejo.jobs[0].locationIds, ['purworejo']);
  assert.deepEqual(purworejo.jobs[0].serviceBranchIds, ['sukabumi']);
  assert.equal(purworejo.jobs[1].cells[0].total, 2); // Guru Juli
  assert.equal(purworejo.jobs[2].cells[0].total, 3); // Musyrif Juli
  assert.equal(purworejo.jobs[2].cells[11].total, null); // Musyrif Juni
  const bekasi = matrix.rows[0];
  assert.equal(bekasi.cells[0].total, null);
  assert.equal(bekasi.cells[0].missing, 1);
  assert.equal(bekasi.cells[0].roles, 1);
  assert.deepEqual(
    bekasi.jobs.map((job) => job.role),
    ['Guru']
  );
  assert.equal(bekasi.jobs[0].cells[0].total, null); // jabatan belum terhitung
  assert.equal(bekasi.jobs[0].cells[0].missing, 1);
  const sukabumi = matrix.rows[2];
  assert.equal(sukabumi.cells[0].total, null);
  assert.equal(sukabumi.cells[0].missing, 0);
  assert.equal(sukabumi.cells[0].roles, 0);
  assert.deepEqual(sukabumi.jobs, []);

  // Total menghitung setiap jabatan sekali (Bendahara tidak diulang per
  // cabang) dan tetap memuat jabatan tanpa alokasi (Sekretaris); baris di
  // luar daftar cabang (Magelang) tidak dihitung.
  assert.equal(matrix.total[0].total, 7); // 6 + 1 Sekretaris
  assert.equal(matrix.total[0].missing, 1);
  assert.equal(matrix.unattributed, 1);
  assert.equal(matrix.total[11].total, null);
  assert.equal(matrix.total[11].missing, 5);

  // Pemakaian terfilter (seperti aplikasi: baris sudah disaring per cabang
  // sebelum masuk matriks) tidak memuat jabatan cabang/lembaga lain.
  const scopedRows = rows.filter((row) => row.campus === 'Bekasi');
  const filtered = campusNeedMatrix(scopedRows, ['Bekasi']);
  assert.equal(filtered.total[0].total, null);
  assert.deepEqual(filtered.rows[0].jobs.map((job) => job.role), ['Guru']);
});

test('key usulan cabang jabatan global diturunkan dari baris lembaga dengan mandat cabang', () => {
  const roles = [
    {
      key: 'null:job-g',
      branchId: null,
      jobId: 'job-g',
      campus: ALL_BRANCHES_CAMPUS,
      role: 'Guru',
      method: 'ratio',
      studentsPerStaff: 10,
      populationByMonth: { 5: 999 },
      year: 2026,
      canManage: false,
    },
  ];
  const branches = [
    { id: 'pwr', name: 'Purworejo', can_manage: true, can_review: false, can_approve: false },
    { id: 'skb', name: 'Sukabumi', can_manage: false },
  ];
  assert.equal(roleJobId('null:job-g'), 'job-g');
  assert.equal(roleJobId('pwr:job-g'), 'job-g');
  assert.equal(roleBranchId('null:job-g'), null);
  assert.equal(roleBranchId('pwr:job-g'), 'pwr');

  const scoped = scopedRoleForKey(roles, branches, 'pwr:job-g');
  assert.equal(scoped.key, 'pwr:job-g');
  assert.equal(scoped.branchId, 'pwr');
  assert.equal(scoped.campus, 'Purworejo');
  assert.equal(scoped.role, 'Guru');
  assert.equal(scoped.studentsPerStaff, 10);
  assert.equal(scoped.canManage, true);
  assert.equal(scoped.populationByMonth, undefined);
  assert.equal(scopedRoleForKey(roles, branches, 'skb:job-g').canManage, false);
  assert.equal(scopedRoleForKey(roles, branches, 'null:job-g'), roles[0]);
  assert.equal(scopedRoleForKey(roles, branches, 'hilang:job-g'), null);
});

test('usulan cabang jabatan global menghitung kebutuhan, saran, dan proyeksi per cabang', () => {
  const roles = [
    {
      key: 'null:job-g',
      branchId: null,
      jobId: 'job-g',
      campus: ALL_BRANCHES_CAMPUS,
      role: 'Guru',
      method: 'ratio',
      studentsPerStaff: 10,
      year: 2026,
    },
  ];
  const branches = [{ id: 'skb', name: 'Sukabumi', can_manage: true }];
  const scoped = scopedRoleForKey(roles, branches, 'skb:job-g');
  const context = {
    hibro: { loaded: true, allocations: [] },
    studentSnapshot: {
      month: 5,
      rows: [
        { branch_id: 'pwr', total: 100 },
        { branch_id: 'skb', total: 50 },
      ],
    },
  };
  assert.equal(computeRoleRow(roles[0], 5, context).need, 15);
  const branchRow = computeRoleRow(scoped, 5, context);
  assert.equal(branchRow.need, 5);
  assert.equal(branchRow.students, 50);
  assert.equal(branchRow.campus, 'Sukabumi');
  const proposal = {
    method: 'ratio',
    parameters: { studentsPerStaff: 10, proposalPopulationByMonth: { 5: 40 } },
  };
  assert.equal(computeProposalRow(scoped, proposal, 5, context).need, 4);
  assert.equal(computeProposalRow(scoped, proposal, 5, context).campus, 'Sukabumi');
});

test('baris lembaga menghitung proyeksi usulan cabang untuk jabatan global yang sama', () => {
  const role = {
    key: 'null:job-g',
    branchId: null,
    jobId: 'job-g',
    year: 2026,
    method: 'structural',
    formation: 5,
  };
  const branchPlan = {
    id: 'plan-b',
    roleKey: 'skb:job-g',
    status: 'approved',
    tambahan: 1,
    effectiveMonth: 5,
    schedule: { startMonth: 5, endMonth: 5, interval: 1, academic: false },
  };
  const branchCandidate = {
    planId: 'plan-b',
    roleKey: 'skb:job-g',
    stage: 'accepted',
    startMonth: 5,
    workType: 'FT',
    monthlyHours: 20,
  };
  const base = computeRoleRow(role, 5, { policy: EXAMPLE_MANPOWER_POLICY });
  assert.equal(base.projected.total, 0);
  assert.equal(base.projectedGap, 5);
  const covered = computeRoleRow(role, 5, {
    policy: EXAMPLE_MANPOWER_POLICY,
    plans: [branchPlan],
    candidates: [branchCandidate],
  });
  assert.equal(covered.projected.total, 1);
  assert.equal(covered.projectedGap, 4);
  // Cabang lain dengan jabatan berbeda tidak ikut terhitung.
  const other = computeRoleRow(role, 5, {
    policy: EXAMPLE_MANPOWER_POLICY,
    plans: [{ ...branchPlan, roleKey: 'skb:job-lain' }],
    candidates: [{ ...branchCandidate, roleKey: 'skb:job-lain' }],
  });
  assert.equal(other.projected.total, 0);
});
