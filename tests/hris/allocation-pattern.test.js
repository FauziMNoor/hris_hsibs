import test from 'node:test';
import assert from 'node:assert/strict';

import {
  latestAllocation,
  groupDatesByMonth,
  allocationUsageByBranch,
  expandAllocationDates,
  summarizeAllocationMonths,
  parseExcludedDates,
  expandAllocationDateRange,
  allocationServicesForMonth,
} from '../../src/lib/hris/allocation-pattern.js';
import { computeRoleRow } from '../../src/lib/hris/staffing-scenario.js';

test('alokasi berpola memilih hari sepekan dan melewati tanggal pengecualian', () => {
  const dates = expandAllocationDates({
    from: '2028-02-25',
    to: '2028-02-29',
    weekdays: [1, 2, 3, 4, 5],
    excludeDates: parseExcludedDates('2028-02-28, 2028-02-28'),
  });
  assert.deepEqual(dates, ['2028-02-25', '2028-02-29']);
  assert.equal(parseExcludedDates('2027-02-29'), null);
  assert.equal(
    expandAllocationDates({ from: '2028-02-29', to: '2028-03-03', weekdays: [2] }),
    null
  );
});

test('prakisi mengambil alokasi terbaru jabatan dan cabang yang sama', () => {
  const assignments = [
    { id: 'a', jabatan_id: 'j', cabang_id: 'b1', work_date: '2027-12-03' },
    { id: 'b', jabatan_id: 'j', cabang_id: 'b2', work_date: '2027-12-20' },
    { id: 'c', jabatan_id: 'k', cabang_id: 'b1', work_date: '2028-01-01' },
    { id: 'd', jabatan_id: 'j', cabang_id: 'b1', work_date: '2027-12-15' },
  ];
  assert.equal(latestAllocation(assignments, { jobId: 'j', branchId: 'b1' }).id, 'd');
  assert.equal(latestAllocation(assignments, { jobId: 'j', branchId: null }).id, 'b');
  assert.equal(latestAllocation(assignments, { jobId: 'k', branchId: 'b1' }).id, 'c');
  assert.equal(latestAllocation([], { jobId: 'j' }), null);
  assert.equal(latestAllocation(assignments, { jobId: 'z', branchId: 'b1' }), null);
});

test('rekap cabang menjumlahkan jam dan menghitung pegawai unik per cabang', () => {
  assert.deepEqual(
    allocationUsageByBranch([
      { cabang_id: 'A', employee_id: 'e', work_date: '2027-12-01', allocated_hours: '4.50' },
      { cabang_id: 'B', employee_id: 'e', work_date: '2027-12-01', allocated_hours: '3.50' },
      { cabang_id: 'A', employee_id: 'e', work_date: '2027-12-02', allocated_hours: 8 },
    ]),
    [
      { cabangId: 'A', hours: 12.5, days: 2, employees: 1 },
      { cabangId: 'B', hours: 3.5, days: 1, employees: 1 },
    ]
  );
});

test('layanan jarak jauh mengikuti filter tujuan tanpa menambah jam atau petugas di sana', () => {
  const assignment = {
    employee_id: 'pegawai',
    cabang_id: 'pusat',
    jabatan_id: 'jabatan',
    work_date: '2026-09-01',
    capacity_hours: 8,
    allocated_hours: 8,
    serviceBranchIds: ['bekasi', 'sukabumi'],
  };
  const allocations = [
    assignment,
    { ...assignment, work_date: '2026-09-02' },
    { ...assignment, work_date: '2026-10-01', serviceBranchIds: ['cabang-lain'] },
  ];
  assert.deepEqual(
    allocationServicesForMonth(allocations, '2026-09').map(({ branchId }) => branchId),
    ['bekasi', 'sukabumi']
  );
  assert.equal(allocationServicesForMonth(allocations, '2026-09', 'bekasi').length, 1);

  const role = { year: 2026, jobId: 'jabatan', method: 'structural', formation: 1 };
  const context = { hibro: { loaded: true, allocations: [assignment] } };
  const pooled = computeRoleRow({ ...role, branchId: null }, 9, context);
  const receiving = computeRoleRow({ ...role, branchId: 'bekasi' }, 9, context);
  assert.equal(pooled.available, 1);
  assert.equal(pooled.allocatedHours, 8);
  assert.equal(receiving.available, null);
  assert.equal(receiving.allocatedHours, 0);
});

test('rentang alokasi lintas bulan memakai kalender yang sama dan dibatasi 366 hari', () => {
  assert.deepEqual(
    expandAllocationDateRange({
      from: '2028-02-28',
      to: '2028-03-02',
      weekdays: [2],
    }),
    ['2028-02-29']
  );
  assert.deepEqual(
    expandAllocationDateRange({
      from: '2026-07-01',
      to: '2026-07-31',
      weekdays: [1],
    }),
    ['2026-07-06', '2026-07-13', '2026-07-20', '2026-07-27']
  );
  assert.equal(
    expandAllocationDateRange({ from: '2027-01-01', to: '2028-01-03', weekdays: [1] }),
    null
  );
  assert.equal(
    expandAllocationDateRange({ from: '2028-03-02', to: '2028-02-28', weekdays: [2] }),
    null
  );
});

test('rekap tanggal per bulan dan hasil simpan berpola mengikuti tanggal yang dikirim', () => {
  const dates = ['2027-07-05', '2027-07-12', '2027-08-02', '2027-08-09'];
  assert.deepEqual(groupDatesByMonth(dates), [
    { key: '2027-07', label: 'Jul 2027', count: 2 },
    { key: '2027-08', label: 'Agu 2027', count: 2 },
  ]);
  assert.deepEqual(summarizeAllocationMonths(dates, ['2027-07-12', '2027-08-09']), [
    { key: '2027-07', label: 'Jul 2027', created: 1, skipped: 1 },
    { key: '2027-08', label: 'Agu 2027', created: 1, skipped: 1 },
  ]);
  assert.deepEqual(summarizeAllocationMonths(['bukan-tanggal'], []), []);
});
